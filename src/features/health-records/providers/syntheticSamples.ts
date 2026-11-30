import type { DocumentType } from "../domain/types";

export interface SyntheticSampleSpec {
  id: string;
  titleKey: "hrSampleBloodTest" | "hrSamplePrescription" | "hrSampleDoctorNote";
  defaultTitle: string;
  type: DocumentType;
  imagePath: string;
  documentDate: string;
  /** Companion OCR text only used if headless browser OCR canvas cannot run */
  lines: string[];
}

export const SYNTHETIC_SAMPLES: SyntheticSampleSpec[] = [
  {
    id: "sample-blood-test",
    titleKey: "hrSampleBloodTest",
    defaultTitle: "Sample Blood Test Report",
    type: "blood_test",
    imagePath: "/samples/blood-test-sample.png",
    documentDate: "2026-11-10",
    lines: [
      "SAMPLE - NOT A REAL PATIENT",
      "AAROGYA DIAGNOSTICS LAB REPORT",
      "Collection Date: 10-Nov-2026",
      "Test Name               Result    Unit     Bio. Ref. Interval",
      "HbA1c                   8.2       %        4.0 - 5.6       High",
      "Fasting Blood Glucose   148       mg/dL    70 - 99         High",
      "Total Cholesterol       232       mg/dL    < 200           High",
      "LDL Cholesterol         162       mg/dL    < 100           High",
      "HDL Cholesterol         42        mg/dL    > 40            Normal",
      "Triglycerides           185       mg/dL    < 150           High",
      "Serum Creatinine        1.0       mg/dL    0.7 - 1.3       Normal",
      "Diagnosis: Type 2 Diabetes, Dyslipidemia",
    ],
  },
  {
    id: "sample-prescription",
    titleKey: "hrSamplePrescription",
    defaultTitle: "Sample Printed Prescription",
    type: "prescription",
    imagePath: "/samples/prescription-sample.png",
    documentDate: "2026-11-15",
    lines: [
      "SAMPLE - NOT A REAL PATIENT",
      "COMMUNITY CLINIC OUTPATIENT PRESCRIPTION",
      "Date: 15/11/2026",
      "Diagnosis: Type 2 Diabetes, High Cholesterol",
      "Rx",
      "Tab. Metformin 500 mg 1-0-1 for 30 days",
      "Tab. Glimepiride 1 mg OD for 30 days",
      "Tab. Atorvastatin 20 mg HS for 30 days",
      "Allergy: Peanuts",
      "Dietary Advice: Low salt, avoid sugar, no fried food",
    ],
  },
  {
    id: "sample-doctor-note",
    titleKey: "hrSampleDoctorNote",
    defaultTitle: "Sample Doctor Consultation Note",
    type: "doctor_note",
    imagePath: "/samples/doctor-note-sample.png",
    documentDate: "2026-11-20",
    lines: [
      "SAMPLE - NOT A REAL PATIENT",
      "DOCTOR FOLLOW-UP CONSULTATION NOTE",
      "Date: 20-Nov-2026",
      "Diagnosis: Hypertension, Type 2 Diabetes",
      "Blood Pressure: 148/94 mmHg",
      "HbA1c: 7.9 %",
      "Advised: Low salt diet, avoid pickles, no rice at dinner",
      "Walk 30 minutes daily",
    ],
  },
];
