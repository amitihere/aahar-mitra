import { LAB_DICTIONARY, LabDefinition } from "./labDictionary";
import {
  DocumentType,
  ExtractionResult,
  ExtractionResultSchema,
  ExtractedAllergy,
  ExtractedDiagnosis,
  ExtractedDietaryInstruction,
  ExtractedLab,
  ExtractedMedication,
  LabFlag,
} from "./types";

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

/**
 * Fix common OCR mistakes inside numeric tokens (O/0, l/I/1, decimal commas).
 */
export function normalizeOcrText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    // Decimal commas like "8,2" or "148,5" (but not 1,200) -> "8.2"
    .replace(/(\d),(\d{1,2})(?!\d)/g, "$1.$2")
    // Fix 'O' or 'o' embedded in numbers, e.g., "14O" -> "140", "8.O" -> "8.0", "O.9" -> "0.9"
    .replace(/(?<=\d)[Oo](?=\d|\b|%|\s|$)/g, "0")
    .replace(/(?<=\b)[Oo](?=\.\d)/g, "0")
    .replace(/(?<=\d\.)[Oo]/g, "0")
    // Fix 'l' or 'I' embedded in numbers, e.g., "l48" -> "148", "1l0" -> "110", "8.l" -> "8.1"
    .replace(/(?<=\d)[lI](?=\d|\b|%|\s|$)/g, "1")
    .replace(/\b[lI](?=\d{1,3}\b)/g, "1")
    .replace(/(?<=\d\.)[lI]/g, "1")
    // Clean broken slashes in units/BP
    .replace(/mg\s*\/\s*d[l1i]/gi, "mg/dL")
    .replace(/mmo[l1]\s*\/\s*[l1]/gi, "mmol/L")
    .replace(/mmo[l1]\s*\/\s*mo[l1]/gi, "mmol/mol")
    .replace(/[µu]mo[l1]\s*\/\s*[l1]/gi, "umol/L");
}

function toIsoDate(year: number, month: number, day: number): string | undefined {
  if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Extract collection / report / visit date in ISO YYYY-MM-DD.
 */
export function extractDocumentDate(text: string): string | undefined {
  const lines = text.split("\n");
  const prioritized = [
    ...lines.filter((l) => /(collection|collected|report\s*date|sample|visit|date)/i.test(l)),
    ...lines,
  ];

  for (const line of prioritized) {
    // yyyy-mm-dd
    const iso = line.match(/\b(20\d{2}|19\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (iso) {
      const parsed = toIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
      if (parsed) return parsed;
    }

    // dd-Mon-yyyy or dd Mon yyyy (e.g. 12 Oct 2025, 12-Oct-2025)
    const dMonY = line.match(/\b(\d{1,2})[\s\-/]+([A-Za-z]{3,9})[\s,\-/]+(20\d{2}|19\d{2})\b/);
    if (dMonY) {
      const m = MONTHS[dMonY[2].toLowerCase()];
      if (m) {
        const parsed = toIsoDate(Number(dMonY[3]), m, Number(dMonY[1]));
        if (parsed) return parsed;
      }
    }

    // dd/mm/yyyy or dd-mm-yyyy
    const dmy = line.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|19\d{2})\b/);
    if (dmy) {
      const d = Number(dmy[1]);
      const m = Number(dmy[2]);
      const y = Number(dmy[3]);
      // Indian format dd/mm/yyyy first; if month > 12 swap
      const parsed = m <= 12 ? toIsoDate(y, m, d) : toIsoDate(y, d, m);
      if (parsed) return parsed;
    }
  }

  return undefined;
}

function classifyDocumentType(text: string, hasLabs: boolean, hasMeds: boolean, hasInstructions: boolean): DocumentType {
  const low = text.toLowerCase();
  if (/(discharge summary|date of admission|date of discharge|hospital course)/i.test(low)) {
    return "discharge_summary";
  }
  if (/(prescription|rx\b|tab\.|cap\.|syrup|syp\.|1-0-1|0-0-1|1-1-1|\bod\b|\bbd\b|\btds\b)/i.test(low) && hasMeds) {
    return "prescription";
  }
  if (hasLabs && /(ref|interval|thyrocare|lal\s*path|metropolis|srl|diagnostics|pathology|biochemistry|hematology|lab\s*report)/i.test(low)) {
    return "blood_test";
  }
  if (hasLabs && !hasMeds) return "blood_test";
  if (hasMeds) return "prescription";
  if (hasInstructions || /(advised|doctor|note|follow\s*up|consultation)/i.test(low)) {
    return "doctor_note";
  }
  return "other";
}

function parseNumericRefRange(rangeStr: string | undefined): { low?: number; high?: number } {
  if (!rangeStr) return {};
  const between = rangeStr.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)/i);
  if (between) {
    return { low: parseFloat(between[1]), high: parseFloat(between[2]) };
  }
  const lt = rangeStr.match(/(?:<|<=|below|upto|up to)\s*(\d+(?:\.\d+)?)/i);
  if (lt) {
    return { high: parseFloat(lt[1]) };
  }
  const gt = rangeStr.match(/(?:>|>=|above)\s*(\d+(?:\.\d+)?)/i);
  if (gt) {
    return { low: parseFloat(gt[1]) };
  }
  return {};
}

function computeLabFlag(
  value: number,
  def: LabDefinition,
  extractedRefRange: string | undefined,
  explicitFlagText: string | undefined
): LabFlag {
  if (def.criticalHigh !== undefined && value >= def.criticalHigh) return "critical";
  if (def.criticalLow !== undefined && value <= def.criticalLow) return "critical";

  if (explicitFlagText) {
    const f = explicitFlagText.toLowerCase();
    if (f.includes("crit")) return "critical";
    if (f === "h" || f.includes("high") || f.includes("elevated")) return "high";
    if (f === "l" || f.includes("low")) return "low";
    if (f.includes("norm")) return "normal";
  }

  const ref = parseNumericRefRange(extractedRefRange);
  const saneLow =
    ref.low !== undefined &&
    ref.low >= def.plausibleMin &&
    ref.low <= def.plausibleMax &&
    (def.refHigh === undefined || ref.low <= def.refHigh * 2)
      ? ref.low
      : undefined;
  const saneHigh =
    ref.high !== undefined && ref.high >= def.plausibleMin && ref.high <= def.plausibleMax
      ? ref.high
      : undefined;
  const low = saneLow ?? def.refLow;
  const high = saneHigh ?? def.refHigh;
  if (high !== undefined && value > high) return "high";
  if (low !== undefined && value < low) return "low";
  return "normal";
}

const KNOWN_MEDS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\bmetformin\b/i, canonical: "Metformin" },
  { pattern: /\bglimepiride\b/i, canonical: "Glimepiride" },
  { pattern: /\bgliclazide\b/i, canonical: "Gliclazide" },
  { pattern: /\bsitagliptin\b/i, canonical: "Sitagliptin" },
  { pattern: /\bvildagliptin\b/i, canonical: "Vildagliptin" },
  { pattern: /\bempagliflozin\b/i, canonical: "Empagliflozin" },
  { pattern: /\bdapagliflozin\b/i, canonical: "Dapagliflozin" },
  { pattern: /\binsulin\b/i, canonical: "Insulin" },
  { pattern: /\bamlodipine\b/i, canonical: "Amlodipine" },
  { pattern: /\btelmisartan\b/i, canonical: "Telmisartan" },
  { pattern: /\blosartan\b/i, canonical: "Losartan" },
  { pattern: /\bolmesartan\b/i, canonical: "Olmesartan" },
  { pattern: /\bramipril\b/i, canonical: "Ramipril" },
  { pattern: /\batenolol\b/i, canonical: "Atenolol" },
  { pattern: /\bmetoprolol\b/i, canonical: "Metoprolol" },
  { pattern: /\batorvastatin\b/i, canonical: "Atorvastatin" },
  { pattern: /\brosuvastatin\b/i, canonical: "Rosuvastatin" },
  { pattern: /\bfenofibrate\b/i, canonical: "Fenofibrate" },
  { pattern: /\baspirin\b/i, canonical: "Aspirin" },
  { pattern: /\bclopidogrel\b/i, canonical: "Clopidogrel" },
  { pattern: /\blevothyroxine\b|\bthyronorm\b|\beltroxin\b/i, canonical: "Levothyroxine" },
  { pattern: /\bpantoprazole\b/i, canonical: "Pantoprazole" },
  { pattern: /\bcholecalciferol\b|\bvitamin\s*d3\b/i, canonical: "Vitamin D3" },
  { pattern: /\bmethylcobalamin\b/i, canonical: "Methylcobalamin (Vitamin B12)" },
];

const DIETARY_RULES: Array<{ pattern: RegExp; tag: string; label: string }> = [
  { pattern: /\b(low\s*salt|less\s*salt|restrict\s*salt|limit\s*salt|low\s*sodium|salt\s*free)\b/i, tag: "low_salt", label: "Low salt / low sodium diet" },
  { pattern: /\b(avoid\s*sugar|no\s*sugar|sugar\s*free|cut\s*sugar|avoid\s*sweets|no\s*sweets|avoid\s*sugary)\b/i, tag: "avoid_sugar", label: "Avoid added sugar and sweets" },
  { pattern: /\b(no\s*fried|avoid\s*fried|avoid\s*oily|less\s*oil|low\s*fat|reduce\s*saturated\s*fat)\b/i, tag: "no_fried", label: "Avoid fried and oily foods" },
  { pattern: /\b(no\s*(white\s*)?rice|avoid\s*(white\s*)?rice|limit\s*(white\s*)?rice|stop\s*(white\s*)?rice|reduce\s*(white\s*)?rice)\b/i, tag: "no_rice", label: "Avoid or strictly limit white rice" },
  { pattern: /\b(avoid\s*pickles?|no\s*pickles?|avoid\s*papad|avoid\s*processed)\b/i, tag: "avoid_pickles", label: "Avoid pickles, papads, and processed foods" },
  { pattern: /\b(low\s*potassium|limit\s*potassium|avoid\s*potassium)\b/i, tag: "low_potassium", label: "Limit high-potassium foods" },
  { pattern: /\b(high\s*fib(?:er|re)|increase\s*fib(?:er|re)|more\s*vegetables?|eat\s*salad)\b/i, tag: "high_fiber", label: "Increase fibre and non-starchy vegetables" },
  { pattern: /\b(low\s*glyca?emic|low\s*gi|avoid\s*refined\s*carbs|low\s*carb)\b/i, tag: "low_gi", label: "Follow a low-glycaemic, low-refined-carb diet" },
];

function matchLabOnLine(line: string): { def: LabDefinition; matchedSyn: string; afterText: string } | null {
  const low = line.toLowerCase();
  if (/\bratio\b/.test(low)) return null;

  // Sort synonyms by length descending to prevent "ldl" matching before "vldl" or "glucose" before "fasting blood glucose"
  const candidates: Array<{ def: LabDefinition; syn: string; index: number }> = [];
  for (const def of LAB_DICTIONARY) {
    for (const syn of def.synonyms) {
      const escaped = syn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
      const m = rx.exec(low);
      if (m) {
        candidates.push({ def, syn, index: m.index + m[0].length });
      }
    }
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.syn.length - a.syn.length);
  const best = candidates[0];
  return {
    def: best.def,
    matchedSyn: best.syn,
    afterText: line.slice(Math.max(0, best.index - 1)),
  };
}

/**
 * Pure rule-based parser for Indian medical lab reports, printed prescriptions, and doctor notes.
 */
export function parseMedicalDocumentText(rawText: string): ExtractionResult {
  const normalized = normalizeOcrText(rawText || "");
  const lines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const documentDate = extractDocumentDate(normalized);
  const labs: ExtractedLab[] = [];
  const seenLabKeys = new Set<string>();
  const medications: ExtractedMedication[] = [];
  const seenMedNames = new Set<string>();
  const diagnoses: ExtractedDiagnosis[] = [];
  const seenDiagnoses = new Set<string>();
  const dietaryInstructions: ExtractedDietaryInstruction[] = [];
  const seenDietaryTags = new Set<string>();
  const allergies: ExtractedAllergy[] = [];
  const seenAllergies = new Set<string>();
  const warnings: string[] = [];

  for (const line of lines) {
    // 1. Blood Pressure special handling ("BP 148/94 mmHg" or "148 / 94")
    const bpInline = line.match(
      /(?:blood\s*pressure|\bb\.?p\.?\b)[^0-9]{0,20}(\d{2,3})\s*\/\s*(\d{2,3})(?:\s*(mmhg))?/i
    );
    if (bpInline && !seenLabKeys.has("bp")) {
      const sys = Number(bpInline[1]);
      const dia = Number(bpInline[2]);
      const plausible = sys >= 60 && sys <= 260 && dia >= 35 && dia <= 160 && sys > dia;
      const flag: LabFlag =
        sys >= 180 || dia >= 120
          ? "critical"
          : sys >= 140 || dia >= 90
          ? "high"
          : sys < 90 || dia < 60
          ? "low"
          : "normal";
      const def = LAB_DICTIONARY.find((d) => d.key === "bp")!;
      labs.push({
        key: "bp",
        rawName: "Blood Pressure",
        value: `${sys}/${dia}`,
        unit: "mmHg",
        referenceRange: def.defaultRefRange,
        flag,
        plausible,
        confidence: plausible && bpInline[3] ? "high" : plausible ? "medium" : "low",
        sourceSnippet: line.slice(0, 140),
      });
      seenLabKeys.add("bp");
      if (!plausible) {
        warnings.push(`Implausible Blood Pressure reading (${sys}/${dia}) — please verify.`);
      }
      continue;
    }

    // 2. General Lab Row Match
    const hit = matchLabOnLine(line);
    if (hit && !seenLabKeys.has(hit.def.key)) {
      const def = hit.def;
      const tail = hit.afterText.trim();
      const valUnitMatch = tail.match(
        /^[:\-\s|)]*([<>]?\s*\d+(?:\.\d+)?)\s*(mg\/d[lL]|mmol\/[lL]|mmol\/mol|umol\/[lL]|mEq\/[lL]|uIU\/m[lL]|mIU\/[lL]|g\/d[lL]|ng\/m[lL]|pg\/m[lL]|U\/[lL]|mL\/min(?:\/1\.73\s*m2)?|%)?(.*)$/i
      );

      if (valUnitMatch) {
        const rawValNum = parseFloat(valUnitMatch[1].replace(/[<>]/g, "").trim());
        if (!Number.isNaN(rawValNum)) {
          const detectedUnitRaw = (valUnitMatch[2] || "").trim();
          const rest = (valUnitMatch[3] || "").trim();

          // Detect unit conversion if unit differs from canonical
          const converted = def.convertToCanonical
            ? def.convertToCanonical(rawValNum, detectedUnitRaw.toLowerCase())
            : null;
          const finalValue = converted !== null ? converted : rawValNum;
          const finalUnit = def.canonicalUnit;

          // Extract reference range from remaining line text
          const refMatch = rest.match(
            /(\d+(?:\.\d+)?\s*(?:-|to|–)\s*\d+(?:\.\d+)?|(?:<|<=|>|>=)\s*\d+(?:\.\d+)?)/i
          );
          const extractedRef = refMatch ? refMatch[1].replace(/\s+/g, " ").trim() : undefined;

          // Explicit H / L / High / Low flag
          const flagMatch = rest.match(/\b(critical|high|low|normal|elevated|[HL])\b/i);
          const explicitFlag = flagMatch ? flagMatch[1] : undefined;

          const plausible =
            finalValue >= def.plausibleMin && finalValue <= def.plausibleMax;
          const flag = computeLabFlag(finalValue, def, extractedRef, explicitFlag);

          const hasUnit = Boolean(detectedUnitRaw);
          const hasRef = Boolean(extractedRef);
          const confidence = !plausible
            ? "low"
            : hasUnit && hasRef
            ? "high"
            : hasUnit || hasRef
            ? "medium"
            : "low";

          labs.push({
            key: def.key,
            rawName: def.displayName,
            value: finalValue,
            unit: finalUnit,
            originalValue: converted !== null ? String(rawValNum) : undefined,
            originalUnit: converted !== null ? detectedUnitRaw || undefined : undefined,
            referenceRange: extractedRef || def.defaultRefRange,
            flag,
            plausible,
            confidence,
            sourceSnippet: line.slice(0, 140),
          });
          seenLabKeys.add(def.key);

          if (!plausible) {
            warnings.push(
              `Implausible ${def.displayName} value (${finalValue} ${finalUnit}) — likely OCR error, please confirm.`
            );
          }
        }
      }
    }

    // 3. Medication Parsing (Printed Prescriptions)
    for (const med of KNOWN_MEDS) {
      if (med.pattern.test(line) && !seenMedNames.has(med.canonical)) {
        const doseMatch = line.match(/(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units))/i);
        const freqMatch = line.match(
          /\b([01]-[01]-[01](?:-[01])?|OD|BD|BID|TDS|TID|QID|HS|SOS|once\s*daily|twice\s*daily|bedtime)\b/i
        );
        const durMatch = line.match(/\b(?:for\s*)?(\d+\s*(?:days?|weeks?|months?))\b/i);
        const hasStructuredFreq = Boolean(doseMatch || freqMatch);
        medications.push({
          name: med.canonical,
          dose: doseMatch ? doseMatch[1].replace(/\s+/g, " ") : undefined,
          frequency: freqMatch ? freqMatch[1].toUpperCase() : undefined,
          duration: durMatch ? durMatch[1] : undefined,
          confidence: doseMatch && freqMatch ? "high" : hasStructuredFreq ? "medium" : "low",
          sourceSnippet: line.slice(0, 140),
        });
        seenMedNames.add(med.canonical);
      }
    }

    // Also detect generic "Tab. Name 500mg 1-0-1" lines if not already matched
    const tabGeneric = line.match(
      /^(?:tab\.?|cap\.?|tablet|capsule)\s+([A-Za-z][A-Za-z0-9\-]{2,25})(?:\s+(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml)))?(?:\s+([01]-[01]-[01]|OD|BD|TDS|HS))?/i
    );
    if (tabGeneric) {
      const cleanName = tabGeneric[1].trim();
      if (!seenMedNames.has(cleanName) && !KNOWN_MEDS.some((m) => m.pattern.test(cleanName))) {
        medications.push({
          name: cleanName,
          dose: tabGeneric[2],
          frequency: tabGeneric[3]?.toUpperCase(),
          confidence: tabGeneric[2] && tabGeneric[3] ? "medium" : "low",
          sourceSnippet: line.slice(0, 140),
        });
        seenMedNames.add(cleanName);
      }
    }

    // 4. Diagnoses
    if (/(type\s*2\s*diabetes|diabetes\s*mellitus|\bt2dm\b|\bdiabetic\b)/i.test(line) && !seenDiagnoses.has("diabetes")) {
      diagnoses.push({
        name: "Type 2 Diabetes",
        mappedCondition: "diabetes",
        confidence: "high",
        sourceSnippet: line.slice(0, 140),
      });
      seenDiagnoses.add("diabetes");
    }
    if (/(hypertension|essential\s*htn|\bhtn\b|high\s*blood\s*pressure)/i.test(line) && !seenDiagnoses.has("hypertension")) {
      diagnoses.push({
        name: "Hypertension",
        mappedCondition: "hypertension",
        confidence: "high",
        sourceSnippet: line.slice(0, 140),
      });
      seenDiagnoses.add("hypertension");
    }
    if (/(dyslipidemia|hypercholesterolemia|high\s*cholesterol|hyperlipidemia)/i.test(line) && !seenDiagnoses.has("high_cholesterol")) {
      diagnoses.push({
        name: "High Cholesterol / Dyslipidemia",
        mappedCondition: "high_cholesterol",
        confidence: "high",
        sourceSnippet: line.slice(0, 140),
      });
      seenDiagnoses.add("high_cholesterol");
    }

    // 5. Dietary Instructions
    for (const rule of DIETARY_RULES) {
      if (rule.pattern.test(line) && !seenDietaryTags.has(rule.tag)) {
        dietaryInstructions.push({
          text: rule.label,
          tag: rule.tag,
          confidence: "high",
          sourceSnippet: line.slice(0, 140),
        });
        seenDietaryTags.add(rule.tag);
      }
    }

    // 6. Allergies (avoid "no known drug allergies" / "nkda" / "none")
    const allergyLine = line.match(/(?:allerg(?:y|ies|ic\s*to))\s*[:\-]\s*(.+)$/i);
    if (allergyLine) {
      const rawAll = allergyLine[1].trim();
      if (!/^(none|nil|no\s*known|nkda|nka)\b/i.test(rawAll)) {
        for (const item of rawAll.split(/[,;/]/).map((s) => s.trim()).filter(Boolean)) {
          const clean = item.replace(/\.$/, "");
          if (clean.length >= 2 && !seenAllergies.has(clean.toLowerCase())) {
            allergies.push({
              name: clean,
              confidence: "medium",
              sourceSnippet: line.slice(0, 140),
            });
            seenAllergies.add(clean.toLowerCase());
          }
        }
      }
    }
  }

  const documentType = classifyDocumentType(
    normalized,
    labs.length > 0,
    medications.length > 0,
    dietaryInstructions.length > 0
  );

  // Honest limitation notice for prescriptions / handwritten notes
  if (documentType === "prescription" || (medications.length === 0 && /\brx\b/i.test(normalized))) {
    warnings.push(
      "Handwriting may not be read correctly. Please check each line (or use AI scan when available)."
    );
  }

  if (labs.length === 0 && medications.length === 0 && dietaryInstructions.length === 0) {
    warnings.push(
      "Few structured values detected. Review carefully or retake a clearer photo in good light."
    );
  }

  return ExtractionResultSchema.parse({
    documentType,
    documentDate,
    labs,
    medications,
    diagnoses,
    dietaryInstructions,
    allergies,
    warnings,
  });
}
