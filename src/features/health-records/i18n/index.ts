import en from "./en.json";
import te from "./te.json";
import hi from "./hi.json";
import ta from "./ta.json";
import kn from "./kn.json";
import bn from "./bn.json";
import mr from "./mr.json";

export type HealthRecordsStrings = typeof en;
export type AllHrLangCode = "en" | "te" | "hi" | "ta" | "kn" | "bn" | "mr";

export const healthRecordsI18n: Record<AllHrLangCode, HealthRecordsStrings> = {
  en,
  te,
  hi,
  ta: { ...en, ...ta },
  kn: { ...en, ...kn },
  bn: { ...en, ...bn },
  mr: { ...en, ...mr },
};

export function tHr(
  lang: string,
  key: keyof HealthRecordsStrings,
  vars?: Record<string, string>
): string {
  const dict = healthRecordsI18n[(lang as AllHrLangCode) in healthRecordsI18n ? (lang as AllHrLangCode) : "en"];
  let str = dict[key] ?? en[key] ?? key;
  if (vars) {
    Object.entries(vars).forEach(([k, v]) => {
      str = str.replace(`{${k}}`, v);
    });
  }
  return str;
}
