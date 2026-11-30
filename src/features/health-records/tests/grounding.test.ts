import { evaluateFood } from "@/lib/rulesEngine";
import { classifyIntent } from "@/lib/intentService";
import { runDietPipeline } from "@/lib/dietEngine";
import type { UserProfile } from "@/lib/profileStore";
import { parseMedicalDocumentText } from "../domain/parser";
import { applyConfirmedDocumentToProfile } from "../application/profileMerge";
import { LlmVisionExtractor } from "../providers/LlmVisionExtractor";
import { LocalOcrExtractor } from "../providers/LocalOcrExtractor";
import type { HealthDocument } from "../domain/types";

describe("health-records grounding & safety integration", () => {
  const originalFlag = process.env.NEXT_PUBLIC_FEATURE_HEALTH_RECORDS;

  afterEach(() => {
    if (originalFlag === undefined) {
      delete process.env.NEXT_PUBLIC_FEATURE_HEALTH_RECORDS;
    } else {
      process.env.NEXT_PUBLIC_FEATURE_HEALTH_RECORDS = originalFlag;
    }
  });

  it("updates profile labs & provenance on confirm and tightens high-GI food verdict", () => {
    const emptyProfile: UserProfile = {
      id: "user-test-1",
      name: "Test User",
      conditions: [],
      medications: [],
      labs: {},
      allergies: [],
      doctorNotes: "",
      consentGiven: true,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const extraction = parseMedicalDocumentText(`
      AAROGYA LABS
      Collection Date: ${new Date().toISOString().slice(0, 10)}
      HbA1c 8.5 % 4.0 - 5.6 High
      Fasting Blood Glucose 155 mg/dL 70 - 99 High
      Dietary Advice: Low salt, no fried food
    `);

    const draftDoc: HealthDocument = {
      id: "doc-confirm-1",
      profileId: emptyProfile.id,
      title: "Blood Report",
      type: "blood_test",
      documentDate: extraction.documentDate,
      pages: [],
      extracted: extraction,
      extractor: "local-ocr",
      status: "needs_review",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const { updatedProfile, confirmedDoc } = applyConfirmedDocumentToProfile(
      emptyProfile,
      draftDoc,
      extraction
    );

    expect(confirmedDoc.status).toBe("confirmed");
    expect(updatedProfile.labs.hba1c).toBe(8.5);
    expect(updatedProfile.labsSource?.documentId).toBe("doc-confirm-1");
    expect(updatedProfile.dietaryRestrictions).toEqual(expect.arrayContaining(["low_salt", "no_fried"]));

    // High HbA1c tightens white rice to Avoid and attaches provenance
    const riceEval = evaluateFood("rice_white", updatedProfile, "en");
    expect(riceEval.verdict).toBe("avoid");
    expect(riceEval.sourceDocId).toBe("doc-confirm-1");
    expect(riceEval.provenance?.labKey).toBe("hba1c");
    expect(riceEval.provenance?.value).toBe(8.5);
    expect(riceEval.reason).toContain("Based on your report");
  });

  it("flags labs older than 90 days and suggests a fresh test while still using them", () => {
    const oldDate = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const staleReportProfile: UserProfile = {
      id: "user-stale",
      name: "Stale Report User",
      conditions: ["diabetes"],
      medications: [],
      labs: { hba1c: 8.4 },
      allergies: [],
      doctorNotes: "",
      consentGiven: true,
      labsSource: {
        documentId: "doc-old-1",
        measuredAt: oldDate,
        labKeys: {
          hba1c: { value: 8.4, unit: "%", measuredAt: oldDate, documentId: "doc-old-1" },
        },
      },
      documents: [
        { id: "doc-old-1", title: "Old Lab", type: "blood_test", documentDate: oldDate, status: "confirmed" },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const res = evaluateFood("rice_white", staleReportProfile, "en");
    expect(res.verdict).toBe("avoid");
    expect(res.profileWarning).toBe(true);
    expect(res.provenance?.isStale).toBe(true);
    expect(res.reason).toContain("90 days");
  });

  it("escalates critical values in report summaries to doctor guidance", () => {
    const criticalProfile: UserProfile = {
      id: "user-crit",
      name: "Critical User",
      conditions: ["diabetes"],
      medications: [],
      labs: { fastingSugar: 340 },
      allergies: [],
      doctorNotes: "",
      consentGiven: true,
      labsSource: {
        documentId: "doc-crit-1",
        measuredAt: new Date().toISOString().slice(0, 10),
        labKeys: {
          fastingSugar: { value: 340, unit: "mg/dL", documentId: "doc-crit-1" },
        },
      },
      documents: [
        { id: "doc-crit-1", title: "Urgent Lab", type: "blood_test", status: "confirmed" },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const res = runDietPipeline("explain my blood report", criticalProfile, "en");
    expect(res.kind).toBe("escalation");
    expect(res.result?.safetyEscalation).toBe(true);
    expect(res.spokenText).toContain("340");
    expect(res.spokenText).toContain("contact your doctor");
  });

  it("recognizes report voice intents in English, Telugu script, and Tanglish", () => {
    expect(classifyIntent("what does my report say").intent).toBe("report_summary");
    expect(classifyIntent("naa report lo em undi").intent).toBe("report_summary");
    expect(classifyIntent("నా బ్లడ్ రిపోర్ట్ లో ఏం ఉంది").intent).toBe("report_summary");

    expect(classifyIntent("what is my latest HbA1c").intent).toBe("report_lab_query");
    expect(classifyIntent("naa hba1c entha").intent).toBe("report_lab_query");

    expect(classifyIntent("add my report").intent).toBe("report_upload");
    expect(classifyIntent("report upload cheyali").intent).toBe("report_upload");

    expect(classifyIntent("when was my last test").intent).toBe("report_last_date");
  });

  it("hides report intents when NEXT_PUBLIC_FEATURE_HEALTH_RECORDS is false", () => {
    process.env.NEXT_PUBLIC_FEATURE_HEALTH_RECORDS = "false";
    expect(classifyIntent("what does my report say").intent).not.toBe("report_summary");
  });

  it("works keyless by default and rejects AI scan with key_not_set when unconfigured", async () => {
    const local = new LocalOcrExtractor();
    expect(local.isConfigured()).toBe(true);

    const ai = new LlmVisionExtractor(false);
    expect(ai.isConfigured()).toBe(false);
    await expect(ai.extract([], "en")).rejects.toThrow("key_not_set");
  });
});
