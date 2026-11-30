import type { UserProfile } from "@/lib/profileStore";
import { findLabDefinition } from "../domain/labDictionary";
import type { ExtractionResult, HealthDocument, ProfileConflict } from "../domain/types";

export interface ConflictResolutionMap {
  [field: string]: "report" | "existing";
}

function getProfileLabValues(extraction: ExtractionResult): {
  hba1c?: number;
  fastingSugar?: number;
  ldl?: number;
  bp?: string;
} {
  const out: { hba1c?: number; fastingSugar?: number; ldl?: number; bp?: string } = {};
  for (const lab of extraction.labs) {
    const def = findLabDefinition(lab.key);
    const pKey = def?.profileLabKey;
    if (!pKey) continue;
    if (pKey === "bp") {
      out.bp = String(lab.value);
    } else if (typeof lab.value === "number") {
      out[pKey] = lab.value;
    } else {
      const num = parseFloat(String(lab.value));
      if (!Number.isNaN(num)) out[pKey] = num;
    }
  }
  return out;
}

/**
 * Detect conflicts between extracted report values and existing profile data
 * so the user always decides rather than silently overwriting.
 */
export function detectProfileConflicts(
  profile: UserProfile | null,
  extraction: ExtractionResult
): ProfileConflict[] {
  if (!profile) return [];
  const conflicts: ProfileConflict[] = [];
  const incomingLabs = getProfileLabValues(extraction);

  if (
    incomingLabs.hba1c !== undefined &&
    profile.labs?.hba1c !== undefined &&
    incomingLabs.hba1c !== profile.labs.hba1c
  ) {
    conflicts.push({
      field: "labs.hba1c",
      label: "HbA1c (%)",
      existingValue: `${profile.labs.hba1c}%`,
      incomingValue: `${incomingLabs.hba1c}%`,
    });
  }
  if (
    incomingLabs.fastingSugar !== undefined &&
    profile.labs?.fastingSugar !== undefined &&
    incomingLabs.fastingSugar !== profile.labs.fastingSugar
  ) {
    conflicts.push({
      field: "labs.fastingSugar",
      label: "Fasting Sugar (mg/dL)",
      existingValue: `${profile.labs.fastingSugar} mg/dL`,
      incomingValue: `${incomingLabs.fastingSugar} mg/dL`,
    });
  }
  if (
    incomingLabs.ldl !== undefined &&
    profile.labs?.ldl !== undefined &&
    incomingLabs.ldl !== profile.labs.ldl
  ) {
    conflicts.push({
      field: "labs.ldl",
      label: "LDL Cholesterol (mg/dL)",
      existingValue: `${profile.labs.ldl} mg/dL`,
      incomingValue: `${incomingLabs.ldl} mg/dL`,
    });
  }
  if (
    incomingLabs.bp !== undefined &&
    profile.labs?.bp !== undefined &&
    incomingLabs.bp !== profile.labs.bp
  ) {
    conflicts.push({
      field: "labs.bp",
      label: "Blood Pressure (mmHg)",
      existingValue: profile.labs.bp,
      incomingValue: incomingLabs.bp,
    });
  }

  return conflicts;
}

/**
 * Pure helper: confirm a HealthDocument and produce an updated UserProfile with provenance.
 */
export function applyConfirmedDocumentToProfile(
  currentProfile: UserProfile | null,
  doc: HealthDocument,
  editedExtraction: ExtractionResult,
  resolutions: ConflictResolutionMap = {}
): { updatedProfile: UserProfile; confirmedDoc: HealthDocument } {
  const now = Date.now();
  const measuredAt = doc.documentDate || editedExtraction.documentDate || new Date(now).toISOString().slice(0, 10);

  const confirmedDoc: HealthDocument = {
    ...doc,
    documentDate: measuredAt,
    extracted: editedExtraction,
    status: "confirmed",
    updatedAt: now,
  };

  const baseProfile: UserProfile = currentProfile ?? {
    id: `user-${now}`,
    name: "My Profile",
    conditions: [],
    medications: [],
    labs: {},
    allergies: [],
    doctorNotes: "",
    consentGiven: true,
    createdAt: now,
    updatedAt: now,
  };

  const incomingLabs = getProfileLabValues(editedExtraction);
  const nextLabs = { ...baseProfile.labs };
  const nextLabKeys: NonNullable<NonNullable<UserProfile["labsSource"]>["labKeys"]> = {
    ...(baseProfile.labsSource?.labKeys || {}),
  };

  const mapLabField = (
    key: "hba1c" | "fastingSugar" | "ldl" | "bp",
    unit: string
  ) => {
    const incoming = incomingLabs[key];
    if (incoming === undefined) return;
    const resolution = resolutions[`labs.${key}`] ?? "report";
    if (resolution === "report") {
      if (key === "bp") {
        nextLabs.bp = String(incoming);
      } else {
        nextLabs[key] = Number(incoming);
      }
      nextLabKeys[key] = {
        value: incoming,
        unit,
        measuredAt,
        documentId: confirmedDoc.id,
      };
    }
  };

  mapLabField("hba1c", "%");
  mapLabField("fastingSugar", "mg/dL");
  mapLabField("ldl", "mg/dL");
  mapLabField("bp", "mmHg");

  // Store any additional extracted labs in labKeys for citation/history as well
  for (const lab of editedExtraction.labs) {
    if (!["hba1c", "fastingSugar", "ldl", "bp"].includes(lab.key)) {
      nextLabKeys[lab.key] = {
        value: lab.value,
        unit: lab.unit,
        measuredAt,
        documentId: confirmedDoc.id,
      };
    }
  }

  // Merge conditions from diagnoses and high lab thresholds
  const condSet = new Set(baseProfile.conditions);
  for (const d of editedExtraction.diagnoses) {
    if (d.mappedCondition) condSet.add(d.mappedCondition);
  }
  if (typeof nextLabs.hba1c === "number" && nextLabs.hba1c >= 6.5) condSet.add("diabetes");
  if (typeof nextLabs.fastingSugar === "number" && nextLabs.fastingSugar >= 126) condSet.add("diabetes");
  if (typeof nextLabs.ldl === "number" && nextLabs.ldl >= 130) condSet.add("high_cholesterol");
  if (nextLabs.bp) {
    const [sys, dia] = nextLabs.bp.split("/").map(Number);
    if ((sys && sys >= 140) || (dia && dia >= 90)) condSet.add("hypertension");
  }

  // Merge medications tagged with [from document]
  const medMap = new Map<string, string>();
  for (const m of baseProfile.medications) {
    medMap.set(m.toLowerCase(), m);
  }
  for (const m of editedExtraction.medications) {
    const label = [m.name, m.dose, m.frequency].filter(Boolean).join(" ") + " (from document)";
    const key = m.name.toLowerCase();
    // Avoid duplicating exact drug name if already present
    const exists = Array.from(medMap.keys()).some((k) => k.includes(key));
    if (!exists) {
      medMap.set(key, label);
    }
  }

  // Merge allergies tagged from document
  const allergySet = new Set(baseProfile.allergies);
  for (const a of editedExtraction.allergies) {
    const exists = Array.from(allergySet).some(
      (ex) => ex.toLowerCase() === a.name.toLowerCase()
    );
    if (!exists) allergySet.add(a.name);
  }

  // Merge dietary instruction tags & doctorNotes
  const restSet = new Set(baseProfile.dietaryRestrictions || []);
  const noteAdditions: string[] = [];
  for (const di of editedExtraction.dietaryInstructions) {
    restSet.add(di.tag);
    if (!baseProfile.doctorNotes.toLowerCase().includes(di.text.toLowerCase())) {
      noteAdditions.push(`${di.text} [from document: ${confirmedDoc.title}]`);
    }
  }
  const nextDoctorNotes = [baseProfile.doctorNotes, ...noteAdditions]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" ");

  const existingSummaries = (baseProfile.documents || []).filter((d) => d.id !== confirmedDoc.id);
  const nextDocs = [
    {
      id: confirmedDoc.id,
      title: confirmedDoc.title,
      type: confirmedDoc.type,
      documentDate: confirmedDoc.documentDate,
      status: confirmedDoc.status,
    },
    ...existingSummaries,
  ];

  const updatedProfile: UserProfile = {
    ...baseProfile,
    conditions: Array.from(condSet),
    medications: Array.from(medMap.values()),
    labs: nextLabs,
    allergies: Array.from(allergySet),
    doctorNotes: nextDoctorNotes,
    dietaryRestrictions: Array.from(restSet),
    documents: nextDocs,
    labsSource: {
      documentId: confirmedDoc.id,
      measuredAt,
      labKeys: nextLabKeys,
    },
    updatedAt: now,
  };

  return { updatedProfile, confirmedDoc };
}

/**
 * Pure helper: remove a deleted document's derived labs & provenance from UserProfile.
 * If another confirmed document provides a lab, fall back to it; otherwise clear that derived lab.
 */
export function removeDocumentFromProfile(
  profile: UserProfile | null,
  removedDocId: string,
  remainingDocs: HealthDocument[]
): UserProfile | null {
  if (!profile) return null;
  const remainingConfirmed = remainingDocs.filter(
    (d) => d.status === "confirmed" && d.id !== removedDocId
  );

  const nextLabs = { ...profile.labs };
  const prevLabKeys = profile.labsSource?.labKeys || {};
  const nextLabKeys: NonNullable<NonNullable<UserProfile["labsSource"]>["labKeys"]> = {};

  for (const [key, info] of Object.entries(prevLabKeys)) {
    if (!info) continue;
    if (info.documentId !== removedDocId) {
      nextLabKeys[key] = info;
      continue;
    }

    // Search remaining confirmed docs for an older measurement of this same lab
    const replacementDoc = remainingConfirmed.find((d) => {
      const vals = getProfileLabValues(d.extracted);
      return (
        (key === "hba1c" && vals.hba1c !== undefined) ||
        (key === "fastingSugar" && vals.fastingSugar !== undefined) ||
        (key === "ldl" && vals.ldl !== undefined) ||
        (key === "bp" && vals.bp !== undefined)
      );
    });

    if (replacementDoc) {
      const vals = getProfileLabValues(replacementDoc.extracted);
      const val = vals[key as "hba1c" | "fastingSugar" | "ldl" | "bp"];
      if (val !== undefined) {
        if (key === "bp") nextLabs.bp = String(val);
        else nextLabs[key as "hba1c" | "fastingSugar" | "ldl"] = Number(val);
        nextLabKeys[key] = {
          value: val,
          unit: info.unit,
          measuredAt: replacementDoc.documentDate,
          documentId: replacementDoc.id,
        };
      }
    } else {
      // Derived only from deleted doc -> remove it
      if (key === "hba1c") delete nextLabs.hba1c;
      if (key === "fastingSugar") delete nextLabs.fastingSugar;
      if (key === "ldl") delete nextLabs.ldl;
      if (key === "bp") delete nextLabs.bp;
    }
  }

  // Rebuild dietaryRestrictions from remaining confirmed documents
  const nextRestrictions = new Set<string>();
  for (const d of remainingConfirmed) {
    for (const di of d.extracted.dietaryInstructions) {
      nextRestrictions.add(di.tag);
    }
  }

  const nextLatest = remainingConfirmed[0];
  return {
    ...profile,
    labs: nextLabs,
    dietaryRestrictions: Array.from(nextRestrictions),
    documents: remainingDocs
      .filter((d) => d.id !== removedDocId)
      .map((d) => ({
        id: d.id,
        title: d.title,
        type: d.type,
        documentDate: d.documentDate,
        status: d.status,
      })),
    labsSource: nextLatest
      ? {
          documentId: nextLatest.id,
          measuredAt: nextLatest.documentDate,
          labKeys: nextLabKeys,
        }
      : undefined,
    updatedAt: Date.now(),
  };
}
