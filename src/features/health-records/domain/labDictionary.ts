export interface LabDefinition {
  key: string;
  displayName: string;
  canonicalUnit: string;
  synonyms: string[];
  defaultRefRange: string;
  refLow?: number;
  refHigh?: number;
  plausibleMin: number;
  plausibleMax: number;
  criticalHigh?: number;
  criticalLow?: number;
  /** Optional unit conversion to canonicalUnit */
  convertToCanonical?: (value: number, unitLower: string) => number | null;
  profileLabKey?: "hba1c" | "fastingSugar" | "ldl" | "bp";
}

export const LAB_DICTIONARY: LabDefinition[] = [
  {
    key: "hba1c",
    displayName: "HbA1c",
    canonicalUnit: "%",
    synonyms: [
      "hba1c",
      "hb a1c",
      "hba1 c",
      "glycosylated hemoglobin",
      "glycated hemoglobin",
      "glycated haemoglobin",
      "glycosylated haemoglobin",
      "a1c",
    ],
    defaultRefRange: "4.0 - 5.6%",
    refLow: 4.0,
    refHigh: 5.6,
    plausibleMin: 3.0,
    plausibleMax: 20.0,
    criticalHigh: 14.0,
    profileLabKey: "hba1c",
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol/mol") || (val > 20 && val < 200 && !unit.includes("%"))) {
        return Math.round((val * 0.09148 + 2.152) * 10) / 10;
      }
      return null;
    },
  },
  {
    key: "fastingSugar",
    displayName: "Fasting Blood Glucose",
    canonicalUnit: "mg/dL",
    synonyms: [
      "fasting blood glucose",
      "fasting plasma glucose",
      "fasting blood sugar",
      "glucose fasting",
      "glucose, fasting",
      "blood sugar fasting",
      "sugar fasting",
      "fbs",
      "fpg",
    ],
    defaultRefRange: "70 - 99 mg/dL",
    refLow: 70,
    refHigh: 99,
    plausibleMin: 30,
    plausibleMax: 650,
    criticalHigh: 300,
    criticalLow: 60,
    profileLabKey: "fastingSugar",
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 18.0182);
      return null;
    },
  },
  {
    key: "ppSugar",
    displayName: "Post-Prandial Glucose (PPBS)",
    canonicalUnit: "mg/dL",
    synonyms: [
      "post prandial blood sugar",
      "postprandial blood glucose",
      "post prandial glucose",
      "glucose post prandial",
      "glucose pp",
      "ppbs",
      "pp blood sugar",
      "2 hr pp glucose",
    ],
    defaultRefRange: "70 - 140 mg/dL",
    refLow: 70,
    refHigh: 140,
    plausibleMin: 40,
    plausibleMax: 700,
    criticalHigh: 300,
    criticalLow: 60,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 18.0182);
      return null;
    },
  },
  {
    key: "randomSugar",
    displayName: "Random Blood Glucose",
    canonicalUnit: "mg/dL",
    synonyms: [
      "random blood sugar",
      "random blood glucose",
      "glucose random",
      "rbs",
      "random sugar",
    ],
    defaultRefRange: "70 - 140 mg/dL",
    refLow: 70,
    refHigh: 140,
    plausibleMin: 40,
    plausibleMax: 700,
    criticalHigh: 300,
    criticalLow: 60,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 18.0182);
      return null;
    },
  },
  {
    key: "totalCholesterol",
    displayName: "Total Cholesterol",
    canonicalUnit: "mg/dL",
    synonyms: ["total cholesterol", "cholesterol total", "serum cholesterol", "cholesterol, total"],
    defaultRefRange: "< 200 mg/dL",
    refLow: 100,
    refHigh: 200,
    plausibleMin: 70,
    plausibleMax: 500,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 38.67);
      return null;
    },
  },
  {
    key: "ldl",
    displayName: "LDL Cholesterol",
    canonicalUnit: "mg/dL",
    synonyms: [
      "ldl cholesterol",
      "ldl-c",
      "ldl",
      "low density lipoprotein",
      "cholesterol ldl",
      "ldl direct",
    ],
    defaultRefRange: "< 100 mg/dL",
    refLow: 0,
    refHigh: 100,
    plausibleMin: 20,
    plausibleMax: 400,
    profileLabKey: "ldl",
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 38.67);
      return null;
    },
  },
  {
    key: "hdl",
    displayName: "HDL Cholesterol",
    canonicalUnit: "mg/dL",
    synonyms: ["hdl cholesterol", "hdl-c", "hdl", "high density lipoprotein", "cholesterol hdl"],
    defaultRefRange: "> 40 mg/dL",
    refLow: 40,
    refHigh: 100,
    plausibleMin: 10,
    plausibleMax: 150,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 38.67);
      return null;
    },
  },
  {
    key: "triglycerides",
    displayName: "Triglycerides",
    canonicalUnit: "mg/dL",
    synonyms: ["triglycerides", "serum triglycerides", "triglyceride", "tgl", "tg"],
    defaultRefRange: "< 150 mg/dL",
    refLow: 0,
    refHigh: 150,
    plausibleMin: 20,
    plausibleMax: 1500,
    criticalHigh: 500,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 88.57);
      return null;
    },
  },
  {
    key: "vldl",
    displayName: "VLDL Cholesterol",
    canonicalUnit: "mg/dL",
    synonyms: ["vldl cholesterol", "vldl-c", "vldl", "very low density lipoprotein"],
    defaultRefRange: "5 - 30 mg/dL",
    refLow: 5,
    refHigh: 30,
    plausibleMin: 2,
    plausibleMax: 200,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 38.67);
      return null;
    },
  },
  {
    key: "bp",
    displayName: "Blood Pressure",
    canonicalUnit: "mmHg",
    synonyms: ["blood pressure", "bp", "b.p", "b.p."],
    defaultRefRange: "< 120/80 mmHg",
    refLow: 90,
    refHigh: 120,
    plausibleMin: 60,
    plausibleMax: 260,
    criticalHigh: 180,
    profileLabKey: "bp",
  },
  {
    key: "creatinine",
    displayName: "Serum Creatinine",
    canonicalUnit: "mg/dL",
    synonyms: ["serum creatinine", "creatinine, serum", "creatinine"],
    defaultRefRange: "0.7 - 1.3 mg/dL",
    refLow: 0.7,
    refHigh: 1.3,
    plausibleMin: 0.2,
    plausibleMax: 15.0,
    criticalHigh: 5.0,
    convertToCanonical: (val, unit) => {
      if (unit.includes("umol") || unit.includes("µmol")) return Math.round((val / 88.4) * 100) / 100;
      return null;
    },
  },
  {
    key: "urea",
    displayName: "Blood Urea",
    canonicalUnit: "mg/dL",
    synonyms: ["blood urea", "serum urea", "urea", "bun"],
    defaultRefRange: "15 - 40 mg/dL",
    refLow: 15,
    refHigh: 40,
    plausibleMin: 4,
    plausibleMax: 250,
    convertToCanonical: (val, unit) => {
      if (unit.includes("mmol")) return Math.round(val * 6.006);
      return null;
    },
  },
  {
    key: "egfr",
    displayName: "eGFR",
    canonicalUnit: "mL/min/1.73m2",
    synonyms: ["egfr", "estimated gfr", "gfr"],
    defaultRefRange: ">= 90 mL/min/1.73m2",
    refLow: 60,
    refHigh: 140,
    plausibleMin: 5,
    plausibleMax: 160,
    criticalLow: 15,
  },
  {
    key: "uricAcid",
    displayName: "Uric Acid",
    canonicalUnit: "mg/dL",
    synonyms: ["uric acid", "serum uric acid"],
    defaultRefRange: "3.5 - 7.2 mg/dL",
    refLow: 3.5,
    refHigh: 7.2,
    plausibleMin: 1.0,
    plausibleMax: 18.0,
    convertToCanonical: (val, unit) => {
      if (unit.includes("umol") || unit.includes("µmol")) return Math.round((val / 59.48) * 10) / 10;
      return null;
    },
  },
  {
    key: "sodium",
    displayName: "Serum Sodium",
    canonicalUnit: "mEq/L",
    synonyms: ["serum sodium", "sodium", "na+", "na"],
    defaultRefRange: "136 - 145 mEq/L",
    refLow: 136,
    refHigh: 145,
    plausibleMin: 105,
    plausibleMax: 175,
    criticalLow: 120,
    criticalHigh: 160,
  },
  {
    key: "potassium",
    displayName: "Serum Potassium",
    canonicalUnit: "mEq/L",
    synonyms: ["serum potassium", "potassium", "k+"],
    defaultRefRange: "3.5 - 5.1 mEq/L",
    refLow: 3.5,
    refHigh: 5.1,
    plausibleMin: 2.0,
    plausibleMax: 8.0,
    criticalLow: 2.8,
    criticalHigh: 6.2,
  },
  {
    key: "hemoglobin",
    displayName: "Hemoglobin",
    canonicalUnit: "g/dL",
    synonyms: ["hemoglobin", "haemoglobin", "hb%", "hb"],
    defaultRefRange: "12.0 - 16.5 g/dL",
    refLow: 12.0,
    refHigh: 16.5,
    plausibleMin: 4.0,
    plausibleMax: 22.0,
    criticalLow: 7.0,
  },
  {
    key: "tsh",
    displayName: "TSH",
    canonicalUnit: "uIU/mL",
    synonyms: ["thyroid stimulating hormone", "tsh ultrasensitive", "tsh"],
    defaultRefRange: "0.4 - 4.5 uIU/mL",
    refLow: 0.4,
    refHigh: 4.5,
    plausibleMin: 0.01,
    plausibleMax: 150,
  },
  {
    key: "vitaminD",
    displayName: "Vitamin D (25-OH)",
    canonicalUnit: "ng/mL",
    synonyms: ["vitamin d", "25-oh vitamin d", "25 oh vitamin d", "vit d", "25-hydroxy vitamin d"],
    defaultRefRange: "30 - 100 ng/mL",
    refLow: 30,
    refHigh: 100,
    plausibleMin: 3,
    plausibleMax: 180,
    convertToCanonical: (val, unit) => {
      if (unit.includes("nmol")) return Math.round((val / 2.496) * 10) / 10;
      return null;
    },
  },
  {
    key: "vitaminB12",
    displayName: "Vitamin B12",
    canonicalUnit: "pg/mL",
    synonyms: ["vitamin b12", "vit b12", "cyanocobalamin", "b12"],
    defaultRefRange: "200 - 900 pg/mL",
    refLow: 200,
    refHigh: 900,
    plausibleMin: 40,
    plausibleMax: 2500,
    convertToCanonical: (val, unit) => {
      if (unit.includes("pmol")) return Math.round(val * 1.355);
      return null;
    },
  },
  {
    key: "sgpt",
    displayName: "SGPT (ALT)",
    canonicalUnit: "U/L",
    synonyms: ["sgpt", "alt", "alanine aminotransferase", "sgpt (alt)", "alt (sgpt)"],
    defaultRefRange: "7 - 45 U/L",
    refLow: 7,
    refHigh: 45,
    plausibleMin: 3,
    plausibleMax: 1500,
  },
  {
    key: "sgot",
    displayName: "SGOT (AST)",
    canonicalUnit: "U/L",
    synonyms: ["sgot", "ast", "aspartate aminotransferase", "sgot (ast)", "ast (sgot)"],
    defaultRefRange: "8 - 45 U/L",
    refLow: 8,
    refHigh: 45,
    plausibleMin: 3,
    plausibleMax: 1500,
  },
];

export function findLabDefinition(key: string): LabDefinition | undefined {
  return LAB_DICTIONARY.find((d) => d.key === key);
}
