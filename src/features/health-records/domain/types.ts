import { z } from "zod";

export const DocumentTypeSchema = z.enum([
  "blood_test",
  "prescription",
  "doctor_note",
  "discharge_summary",
  "other",
]);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const ConfidenceSchema = z.enum(["high", "medium", "low"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceSchema>;

export const LabFlagSchema = z.enum(["low", "normal", "high", "critical"]);
export type LabFlag = z.infer<typeof LabFlagSchema>;

export const ExtractedLabSchema = z.object({
  key: z.string().min(1),
  rawName: z.string().min(1),
  value: z.union([z.number(), z.string()]),
  unit: z.string(),
  originalValue: z.string().optional(),
  originalUnit: z.string().optional(),
  referenceRange: z.string().optional(),
  flag: LabFlagSchema.optional(),
  plausible: z.boolean().optional(),
  confirmed: z.boolean().optional(),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string(),
});
export type ExtractedLab = z.infer<typeof ExtractedLabSchema>;

export const ExtractedMedicationSchema = z.object({
  name: z.string().min(1),
  dose: z.string().optional(),
  frequency: z.string().optional(),
  duration: z.string().optional(),
  confirmed: z.boolean().optional(),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string(),
});
export type ExtractedMedication = z.infer<typeof ExtractedMedicationSchema>;

export const ExtractedDiagnosisSchema = z.object({
  name: z.string().min(1),
  mappedCondition: z.enum(["diabetes", "hypertension", "high_cholesterol"]).optional(),
  confirmed: z.boolean().optional(),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string(),
});
export type ExtractedDiagnosis = z.infer<typeof ExtractedDiagnosisSchema>;

export const ExtractedDietaryInstructionSchema = z.object({
  text: z.string().min(1),
  tag: z.string().min(1),
  confirmed: z.boolean().optional(),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string(),
});
export type ExtractedDietaryInstruction = z.infer<typeof ExtractedDietaryInstructionSchema>;

export const ExtractedAllergySchema = z.object({
  name: z.string().min(1),
  confirmed: z.boolean().optional(),
  confidence: ConfidenceSchema,
  sourceSnippet: z.string(),
});
export type ExtractedAllergy = z.infer<typeof ExtractedAllergySchema>;

export const ExtractionResultSchema = z.object({
  documentType: DocumentTypeSchema,
  documentDate: z.string().optional(),
  labs: z.array(ExtractedLabSchema),
  medications: z.array(ExtractedMedicationSchema),
  diagnoses: z.array(ExtractedDiagnosisSchema),
  dietaryInstructions: z.array(ExtractedDietaryInstructionSchema),
  allergies: z.array(ExtractedAllergySchema),
  warnings: z.array(z.string()),
});
export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

export interface PageImage {
  id: string;
  name: string;
  mimeType: string;
  displayDataUrl: string;
  ocrDataUrl?: string;
  sampleText?: string;
  width?: number;
  height?: number;
  qualityWarning?: string;
}

export interface PdfFile {
  name: string;
  data: ArrayBuffer;
  mimeType: "application/pdf";
}

export interface DocumentExtractor {
  readonly name: string;
  readonly mode: "local" | "ai";
  isConfigured(): boolean;
  extract(pages: PageImage[] | PdfFile, lang: string): Promise<ExtractionResult>;
}

export interface EncryptedPageBlob {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export type DocumentStatus = "needs_review" | "confirmed";
export type ExtractorUsed = "local-ocr" | "ai-vision" | "sample";

export interface HealthDocument {
  id: string;
  profileId: string;
  title: string;
  type: DocumentType;
  documentDate?: string;
  pages: EncryptedPageBlob[];
  extracted: ExtractionResult;
  extractor: ExtractorUsed;
  status: DocumentStatus;
  createdAt: number;
  updatedAt: number;
}

export interface DecisionProvenance {
  sourceDocId: string;
  labKey: string;
  value: string | number;
  unit?: string;
  measuredAt?: string;
  isStale?: boolean;
}

export interface ProfileConflict {
  field: string;
  label: string;
  existingValue: string;
  incomingValue: string;
}
