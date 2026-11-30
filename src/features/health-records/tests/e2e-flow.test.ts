import { runDietPipeline } from "@/lib/dietEngine";
import type { UserProfile } from "@/lib/profileStore";
import { parseMedicalDocumentText } from "../domain/parser";
import { SYNTHETIC_SAMPLES } from "../providers/syntheticSamples";
import {
  applyConfirmedDocumentToProfile,
  removeDocumentFromProfile,
} from "../application/profileMerge";
import type { HealthDocument } from "../domain/types";

describe("health-records full workflow (upload sample -> confirm -> query -> delete)", () => {
  it("grounds answers in confirmed sample report and clears derived labs after deletion", () => {
    let profile: UserProfile | null = {
      id: "e2e-user-1",
      name: "Demo Patient",
      conditions: [],
      medications: [],
      labs: {},
      allergies: [],
      doctorNotes: "",
      consentGiven: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // 0. Before confirming any report, assistant indicates general advice
    const beforeRes = runDietPipeline("can I eat mango", profile, "en");
    expect(beforeRes.noConfirmedReport).toBe(true);
    expect(beforeRes.spokenText).toContain("I don't have a recent report");

    // 1. Parse synthetic sample blood report
    const sample = SYNTHETIC_SAMPLES[0];
    const extraction = parseMedicalDocumentText(sample.lines.join("\n"));
    expect(extraction.labs.some((l) => l.key === "hba1c" && l.value === 8.2)).toBe(true);

    const draftDoc: HealthDocument = {
      id: "doc-sample-e2e",
      profileId: profile.id,
      title: sample.defaultTitle,
      type: sample.type,
      documentDate: sample.documentDate,
      pages: [],
      extracted: extraction,
      extractor: "sample",
      status: "needs_review",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // 2. Confirm and save to profile
    const { updatedProfile, confirmedDoc } = applyConfirmedDocumentToProfile(
      profile,
      draftDoc,
      extraction
    );
    profile = updatedProfile;
    expect(confirmedDoc.status).toBe("confirmed");
    expect(profile.labs.hba1c).toBe(8.2);
    expect(profile.labs.fastingSugar).toBe(148);
    expect(profile.labs.ldl).toBe(162);

    // 3. Ask "what is my latest HbA1c" -> cited answer
    const labQueryRes = runDietPipeline("what is my latest HbA1c", profile, "en");
    expect(labQueryRes.kind).toBe("verdict");
    expect(labQueryRes.spokenText).toContain("8.2%");
    expect(labQueryRes.result?.sourceDocId).toBe("doc-sample-e2e");

    // 4. Ask "can I eat mango" -> cites report & sets provenance
    const mangoRes = runDietPipeline("can I eat mango", profile, "en");
    expect(mangoRes.result?.sourceDocId).toBe("doc-sample-e2e");
    expect(mangoRes.result?.provenance?.value).toBe(8.2);
    expect(mangoRes.spokenText).toContain("Based on your report");

    // 5. Delete document -> verify derived labs and provenance are gone
    profile = removeDocumentFromProfile(profile, confirmedDoc.id, []);
    expect(profile?.labs.hba1c).toBeUndefined();
    expect(profile?.labs.fastingSugar).toBeUndefined();
    expect(profile?.labs.ldl).toBeUndefined();
    expect(profile?.labsSource).toBeUndefined();
    expect(profile?.documents?.length).toBe(0);

    // 6. Query again -> back to general advice notice
    const afterDeleteRes = runDietPipeline("can I eat mango", profile, "en");
    expect(afterDeleteRes.noConfirmedReport).toBe(true);
    expect(afterDeleteRes.result?.sourceDocId).toBeUndefined();
  });
});
