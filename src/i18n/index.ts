import en from "./en.json";
import hi from "./hi.json";
import te from "./te.json";
import ta from "./ta.json";
import kn from "./kn.json";
import bn from "./bn.json";
import mr from "./mr.json";

export type LangCode = "en" | "hi" | "te" | "ta" | "kn" | "bn" | "mr";
export type Strings = typeof en;

const translations: Record<LangCode, Strings> = { en, hi, te, ta, kn, bn, mr };

export function t(lang: LangCode, key: keyof Strings, vars?: Record<string, string>): string {
  let str = translations[lang]?.[key] ?? translations["en"][key] ?? key;
  if (vars) Object.entries(vars).forEach(([k, v]) => { str = str.replace(`{${k}}`, v); });
  return str;
}

export const LANGUAGES: { code: LangCode; label: string; bcp47: string }[] = [
  { code: "en", label: "English",  bcp47: "en-IN" },
  { code: "hi", label: "हिन्दी",    bcp47: "hi-IN" },
  { code: "te", label: "తెలుగు",   bcp47: "te-IN" },
  { code: "ta", label: "தமிழ்",    bcp47: "ta-IN" },
  { code: "kn", label: "ಕನ್ನಡ",    bcp47: "kn-IN" },
  { code: "bn", label: "বাংলা",    bcp47: "bn-IN" },
  { code: "mr", label: "मराठी",   bcp47: "mr-IN" },
];

export default translations;
