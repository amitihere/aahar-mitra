import en from "./en.json";
import te from "./te.json";
import { healthRecordsI18n, type HealthRecordsStrings } from "@/features/health-records/i18n"; // [health-records]

export type LangCode = "en" | "te";
export type Strings = typeof en & HealthRecordsStrings;

const translations: Record<LangCode, Strings> = {
  en: { ...en, ...healthRecordsI18n.en },
  te: { ...te, ...healthRecordsI18n.te },
};

export function t(lang: LangCode, key: keyof Strings, vars?: Record<string, string>): string {
  let str = translations[lang]?.[key] ?? translations["en"][key] ?? key;
  if (vars) Object.entries(vars).forEach(([k, v]) => { str = str.replace(`{${k}}`, v); });
  return str;
}

export const LANGUAGES: { code: LangCode; label: string; bcp47: string }[] = [
  { code: "en", label: "English", bcp47: "en-IN" },
  { code: "te", label: "తెలుగు",  bcp47: "te-IN" },
];

export default translations;
