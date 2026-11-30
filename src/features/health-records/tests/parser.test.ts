import {
  extractDocumentDate,
  normalizeOcrText,
  parseMedicalDocumentText,
} from "../domain/parser";
import { ExtractionResultSchema } from "../domain/types";

describe("health-records rule-based parser", () => {
  it("normalizes common OCR digit and unit mistakes", () => {
    const cleaned = normalizeOcrText("HbA1c 8,2 %\nFasting Blood Glucose l4O mg / dl\nCreatinine O.9 mg/d1");
    expect(cleaned).toContain("8.2");
    expect(cleaned).toContain("140 mg/dL");
    expect(cleaned).toContain("0.9 mg/dL");
  });

  it("extracts Indian lab report dates across formats", () => {
    expect(extractDocumentDate("Sample Collected: 12-Oct-2026\nReport Date: 13-Oct-2026")).toBe("2026-10-12");
    expect(extractDocumentDate("Date: 15/11/2026")).toBe("2026-11-15");
    expect(extractDocumentDate("Report Date: 2026-08-05")).toBe("2026-08-05");
  });

  it("parses Thyrocare / Dr Lal PathLabs style blood report tables cleanly", () => {
    const fixture = `
      DR LAL PATHLABS DIAGNOSTICS
      Collection Date: 12-Oct-2026
      Test Name                  Result    Unit      Bio. Ref. Interval
      HbA1c                      8.2       %         4.0 - 5.6         High
      Fasting Blood Glucose      148       mg/dL     70 - 99           High
      Total Cholesterol          230       mg/dL     < 200
      LDL Cholesterol            162       mg/dL     < 100
      HDL Cholesterol            44        mg/dL     > 40              Normal
      Triglycerides              190       mg/dL     < 150
      Serum Creatinine           1.1       mg/dL     0.7 - 1.3
      TSH                        3.2       uIU/mL    0.4 - 4.5
      Total Cholesterol / HDL Ratio 5.2
    `;

    const res = parseMedicalDocumentText(fixture);
    expect(ExtractionResultSchema.safeParse(res).success).toBe(true);
    expect(res.documentType).toBe("blood_test");
    expect(res.documentDate).toBe("2026-10-12");

    const hba1c = res.labs.find((l) => l.key === "hba1c");
    expect(hba1c?.value).toBe(8.2);
    expect(hba1c?.unit).toBe("%");
    expect(hba1c?.flag).toBe("high");
    expect(hba1c?.confidence).toBe("high");

    const ldl = res.labs.find((l) => l.key === "ldl");
    expect(ldl?.value).toBe(162);
    expect(ldl?.flag).toBe("high"); // Computed automatically from < 100

    // Ensure ratio line didn't overwrite totalCholesterol
    const totalChol = res.labs.find((l) => l.key === "totalCholesterol");
    expect(totalChol?.value).toBe(230);
  });

  it("converts mmol/L glucose and mmol/mol HbA1c to canonical units while keeping original", () => {
    const fixture = `
      METROPOLIS HEALTHCARE
      Report Date: 05/09/2026
      HbA1c 66 mmol/mol
      Fasting Blood Glucose 8.2 mmol/L
      LDL Cholesterol 4.2 mmol/L
    `;
    const res = parseMedicalDocumentText(fixture);

    const hba1c = res.labs.find((l) => l.key === "hba1c");
    expect(hba1c?.unit).toBe("%");
    expect(hba1c?.value).toBeCloseTo(8.2, 1);
    expect(hba1c?.originalValue).toBe("66");
    expect(hba1c?.originalUnit).toBe("mmol/mol");

    const fbs = res.labs.find((l) => l.key === "fastingSugar");
    expect(fbs?.unit).toBe("mg/dL");
    expect(fbs?.value).toBe(148);
    expect(fbs?.originalUnit).toBe("mmol/L");

    const ldl = res.labs.find((l) => l.key === "ldl");
    expect(ldl?.unit).toBe("mg/dL");
    expect(ldl?.value).toBe(162);
  });

  it("flags implausible OCR numbers with low confidence and warning", () => {
    const noisy = `
      SRL DIAGNOSTICS
      HbA1c 45.0 %
      Fasting Blood Glucose 14O mg/dL
    `;
    const res = parseMedicalDocumentText(noisy);
    const hba1c = res.labs.find((l) => l.key === "hba1c");
    expect(hba1c?.plausible).toBe(false);
    expect(hba1c?.confidence).toBe("low");
    expect(res.warnings.some((w) => w.toLowerCase().includes("implausible"))).toBe(true);

    const fbs = res.labs.find((l) => l.key === "fastingSugar");
    expect(fbs?.value).toBe(140);
  });

  it("handles missing reference ranges and OCR corrupted reference bounds safely", () => {
    const res = parseMedicalDocumentText("HbA1c (Glycated Hemoglobin) 8.2 % 40-56 High\nVitamin D 18 ng/mL");
    const hba1c = res.labs.find((l) => l.key === "hba1c");
    expect(hba1c?.value).toBe(8.2);
    expect(hba1c?.flag).toBe("high");

    const vitD = res.labs.find((l) => l.key === "vitaminD");
    expect(vitD?.value).toBe(18);
    expect(vitD?.flag).toBe("low");
  });

  it("parses printed prescriptions, frequencies, allergies, and dietary tags with handwriting warning", () => {
    const rx = `
      OUTPATIENT PRESCRIPTION
      Date: 15/11/2026
      Diagnosis: Type 2 Diabetes, Hypertension
      Rx
      Tab. Metformin 500 mg 1-0-1 for 30 days
      Tab. Amlodipine 5 mg OD for 30 days
      Tab. Atorvastatin 20 mg HS for 30 days
      Allergy: Peanuts, Shellfish
      Advised: Low salt diet, avoid sugar, no fried food, no white rice
    `;
    const res = parseMedicalDocumentText(rx);
    expect(res.documentType).toBe("prescription");
    expect(res.medications.length).toBe(3);
    expect(res.medications[0]).toMatchObject({
      name: "Metformin",
      dose: "500 mg",
      frequency: "1-0-1",
      duration: "30 days",
    });
    expect(res.medications[1].frequency).toBe("OD");
    expect(res.medications[2].frequency).toBe("HS");
    expect(res.allergies.map((a) => a.name)).toEqual(["Peanuts", "Shellfish"]);
    expect(res.dietaryInstructions.map((d) => d.tag)).toEqual(
      expect.arrayContaining(["low_salt", "avoid_sugar", "no_fried", "no_rice"])
    );
    expect(res.warnings.some((w) => w.includes("Handwriting may not be read correctly"))).toBe(true);
  });
});
