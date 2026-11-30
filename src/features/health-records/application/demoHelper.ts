import { saveProfile, UserProfile } from "@/lib/profileStore";
import { parseMedicalDocumentText } from "../domain/parser";
import type { HealthDocument } from "../domain/types";
import { SYNTHETIC_SAMPLES } from "../providers/syntheticSamples";
import { applyConfirmedDocumentToProfile } from "./profileMerge";
import { grantHealthRecordsConsent, saveHealthDocument } from "./recordsStore";

/**
 * [health-records] Scripted demo helper: loads the synthetic blood test sample,
 * parses it, saves the encrypted document, and confirms it onto the profile.
 */
export async function runDemoSampleReportFlow(
  currentProfile: UserProfile | null
): Promise<UserProfile> {
  grantHealthRecordsConsent();
  const sample = SYNTHETIC_SAMPLES[0];
  const extraction = parseMedicalDocumentText(sample.lines.join("\n"));
  const now = Date.now();
  const doc: HealthDocument = {
    id: `demo-doc-${now}`,
    profileId: currentProfile?.id || "default",
    title: sample.defaultTitle,
    type: sample.type,
    documentDate: sample.documentDate,
    pages: [],
    extracted: extraction,
    extractor: "sample",
    status: "needs_review",
    createdAt: now,
    updatedAt: now,
  };

  const { updatedProfile, confirmedDoc } = applyConfirmedDocumentToProfile(
    currentProfile,
    doc,
    extraction
  );
  await saveHealthDocument(confirmedDoc);
  await saveProfile(updatedProfile);
  return updatedProfile;
}
