import type { FoodEntry } from "@/lib/foodDb";
import type { UserProfile } from "@/lib/profileStore";
import type { LangCode } from "@/i18n";
import type { DetectedScriptLang } from "@/lib/languageDetector";
import { isHealthRecordsEnabled } from "../featureFlag";
import type { DecisionProvenance } from "./types";

export type HealthRecordIntentName =
  | "report_summary"
  | "report_lab_query"
  | "report_upload"
  | "report_last_date";

export interface HealthRecordIntentMatch {
  intent: HealthRecordIntentName;
  rawText: string;
  confidence: number;
  detectedLang: LangCode;
  detectedScript: DetectedScriptLang;
}

const REPORT_UPLOAD_PATTERNS: RegExp[] = [
  /\b(add|upload|scan|take photo of)\s+(my\s+)?(report|prescription|lab|record|document)\b/i,
  /\b(report|prescription|record)\s+(upload|add|scan)\s*(cheyali|cheyyali|cheyandi)?\b/i,
  /(రిపోర్ట్|ప్రిస్క్రిప్షన్).*(అప్లోడ్|జత|స్కాన్)/,
];

const REPORT_LAST_DATE_PATTERNS: RegExp[] = [
  /\bwhen\s+was\s+my\s+(last|latest|recent)\s+(test|report|blood\s*test|lab|checkup)\b/i,
  /\b(last|latest)\s+(report|blood\s*test)\s+date\b/i,
  /\b(last|chivari)\s+(test|report)\s+(eppudu|epudu)\b/i,
  /(చివరి|లాస్ట్).*(టెస్ట్|రిపోర్ట్).*ఎప్పుడు/,
];

const REPORT_LAB_QUERY_PATTERNS: RegExp[] = [
  /\bwhat\s+(is|was)\s+my\s+(latest\s+|last\s+|current\s+)?(hba1c|a1c|sugar|glucose|fasting\s*sugar|cholesterol|ldl|hdl|bp|blood\s*pressure|creatinine|hemoglobin|tsh)\b/i,
  /\b(naa|my)\s+(hba1c|a1c|sugar|bp|ldl|cholesterol)\s+(entha|enta|value|level)\b/i,
  /(నా)\s*(HbA1c|షుగర్|బీపీ|కొలెస్ట్రాల్|LDL)\s*(ఎంత|విలువ)/i,
];

const REPORT_SUMMARY_PATTERNS: RegExp[] = [
  /\bwhat\s+(does|did)\s+my\s+(blood\s+|sugar\s+|lab\s+)?report\s+(say|show|mean)\b/i,
  /\b(explain|summarize|summarise|read)\s+my\s+(blood\s+|sugar\s+|lab\s+|medical\s+)?(report|records?|labs?)\b/i,
  /\b(naa|my)\s+(blood\s+|sugar\s+)?report\s+(lo\s+em\s+undi|lo\s+emi\s+undi|ela\s+undi|gurinchi)\b/i,
  /(నా)\s*(బ్లడ్\s*|షుగర్\s*)?రిపోర్ట్\s*(లో\s*ఏం\s*ఉంది|ఎలా\s*ఉంది|వివరించు|చెప్పు)/,
];

/**
 * Matches health-record specific voice/text intents across English, Telugu, and Tanglish.
 */
export function matchHealthRecordIntent(
  text: string,
  detectedLang: LangCode,
  detectedScript: DetectedScriptLang
): HealthRecordIntentMatch | null {
  if (!isHealthRecordsEnabled()) return null;
  const lower = text.toLowerCase().trim();

  if (REPORT_UPLOAD_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "report_upload", rawText: text, confidence: 0.94, detectedLang, detectedScript };
  }
  if (REPORT_LAST_DATE_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "report_last_date", rawText: text, confidence: 0.94, detectedLang, detectedScript };
  }
  if (REPORT_LAB_QUERY_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "report_lab_query", rawText: text, confidence: 0.94, detectedLang, detectedScript };
  }
  if (REPORT_SUMMARY_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "report_summary", rawText: text, confidence: 0.94, detectedLang, detectedScript };
  }
  return null;
}

export function formatShortDate(isoOrMs: string | number | undefined, lang: LangCode): string {
  if (!isoOrMs) return lang === "te" ? "ఇటీవలి తేదీ" : "recent date";
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return String(isoOrMs);
  return d.toLocaleDateString(lang === "te" ? "en-IN" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function isReportStale90Days(measuredAt?: string, now = Date.now()): boolean {
  if (!measuredAt) return false;
  const t = new Date(measuredAt).getTime();
  if (Number.isNaN(t)) return false;
  return now - t > 90 * 24 * 60 * 60 * 1000;
}

/**
 * Check hard dietary constraints extracted from confirmed doctor documents.
 * Runs at the same priority level as allergies.
 */
export function evaluateDocumentDietaryRestriction(
  food: FoodEntry,
  profile: UserProfile | null,
  lang: LangCode
): { restricted: boolean; reason: string; tag?: string } | null {
  if (!isHealthRecordsEnabled() || !profile?.dietaryRestrictions?.length) return null;
  const tags = profile.dietaryRestrictions;
  const docId = profile.labsSource?.documentId;
  const datePart = profile.labsSource?.measuredAt
    ? formatShortDate(profile.labsSource.measuredAt, lang)
    : undefined;

  const citePrefix = docId
    ? lang === "te"
      ? `${datePart || "మీ"} డాక్టర్ రిపోర్ట్ సూచన ప్రకారం: `
      : `Based on your doctor's advice in your report (${datePart || "confirmed"}): `
    : "";

  if (tags.includes("no_rice") && food.id === "rice_white") {
    return {
      restricted: true,
      tag: "no_rice",
      reason:
        citePrefix +
        (lang === "te"
          ? "తెల్ల అన్నం తీసుకోవద్దని డాక్టర్ సూచించారు — రాగి రొట్టె లేదా జొన్న రొట్టె ప్రయత్నించండి."
          : "Doctor advised avoiding white rice — choose ragi roti or jowar roti instead."),
    };
  }

  if (
    tags.includes("avoid_sugar") &&
    (food.tags.includes("sugary") || food.tags.includes("sweet") || food.id.includes("with_sugar"))
  ) {
    return {
      restricted: true,
      tag: "avoid_sugar",
      reason:
        citePrefix +
        (lang === "te"
          ? "చక్కెర మరియు తీపి పదార్థాలు పూర్తిగా మానేయమని సూచించారు."
          : "Doctor advised avoiding added sugar and sweets."),
    };
  }

  if ((tags.includes("low_salt") || tags.includes("avoid_pickles")) && (food.sodiumMg > 350 || food.tags.includes("pickle"))) {
    return {
      restricted: true,
      tag: "low_salt",
      reason:
        citePrefix +
        (lang === "te"
          ? "ఉప్పు మరియు ఊరగాయలు తగ్గించమని సూచించారు."
          : "Doctor advised a low-salt diet and avoiding salty/pickled foods."),
    };
  }

  if (tags.includes("no_fried") && food.tags.includes("fried")) {
    return {
      restricted: true,
      tag: "no_fried",
      reason:
        citePrefix +
        (lang === "te"
          ? "వేయించిన మరియు నూనె పదార్థాలు మానేయమని సూచించారు."
          : "Doctor advised avoiding fried and oily foods."),
    };
  }

  if (tags.includes("low_potassium") && food.tags.includes("potassium-rich")) {
    return {
      restricted: true,
      tag: "low_potassium",
      reason:
        citePrefix +
        (lang === "te"
          ? "పొటాషియం ఎక్కువగా ఉండే ఆహారాన్ని నివారించమని సూచించారు."
          : "Doctor advised limiting high-potassium foods."),
    };
  }

  return null;
}

const LAB_DISPLAY_LABELS: Record<string, { en: string; te: string }> = {
  hba1c: { en: "HbA1c", te: "HbA1c" },
  fastingSugar: { en: "Fasting sugar", te: "ఉదయం షుగర్" },
  ldl: { en: "LDL cholesterol", te: "LDL కొలెస్ట్రాల్" },
  bp: { en: "BP", te: "బీపీ" },
};

/**
 * Resolve provenance & citation string for a food evaluation when profile has confirmed document labs.
 */
export function resolveDecisionProvenance(
  profile: UserProfile | null,
  lang: LangCode,
  now = Date.now()
): {
  hasConfirmedReport: boolean;
  provenance?: DecisionProvenance;
  citationText?: string;
  staleText?: string;
  noReportNotice?: string;
} {
  if (!isHealthRecordsEnabled()) {
    return { hasConfirmedReport: false };
  }

  const confirmedDoc = profile?.documents?.find((d) => d.status === "confirmed");
  const sourceDocId = profile?.labsSource?.documentId || confirmedDoc?.id;

  if (!sourceDocId) {
    return {
      hasConfirmedReport: false,
      noReportNotice:
        lang === "te"
          ? "మీ ఇటీవలి ఆరోగ్య రిపోర్ట్ లేదు, కాబట్టి ఇది సాధారణ సలహా మాత్రమే. వ్యక్తిగత సలహా కోసం మీ రిపోర్ట్‌ను జతచేయండి."
          : "I don't have a recent report, so this is general advice. Add your report for personal guidance.",
    };
  }

  const labKeys = profile?.labsSource?.labKeys || {};
  const priorityOrder = ["hba1c", "fastingSugar", "bp", "ldl"];
  let chosenKey = priorityOrder.find((k) => labKeys[k]?.value !== undefined);
  if (!chosenKey) {
    chosenKey = Object.keys(labKeys)[0];
  }

  const entry = chosenKey ? labKeys[chosenKey] : undefined;
  const fallbackVal =
    chosenKey === "hba1c"
      ? profile?.labs?.hba1c
      : chosenKey === "fastingSugar"
      ? profile?.labs?.fastingSugar
      : chosenKey === "ldl"
      ? profile?.labs?.ldl
      : chosenKey === "bp"
      ? profile?.labs?.bp
      : undefined;

  const finalVal = entry?.value ?? fallbackVal ?? "confirmed";
  const finalUnit =
    entry?.unit ??
    (chosenKey === "hba1c"
      ? "%"
      : chosenKey === "fastingSugar" || chosenKey === "ldl"
      ? " mg/dL"
      : chosenKey === "bp"
      ? " mmHg"
      : "");
  const measuredAt = entry?.measuredAt || profile?.labsSource?.measuredAt || confirmedDoc?.documentDate;
  const isStale = isReportStale90Days(measuredAt, now);
  const dateLabel = formatShortDate(measuredAt, lang);
  const label = chosenKey ? LAB_DISPLAY_LABELS[chosenKey]?.[lang] || chosenKey : lang === "te" ? "రిపోర్ట్" : "report";

  const unitJoined = finalUnit ? (finalUnit === "%" ? "%" : ` ${finalUnit.trim()}`) : "";
  const citationText =
    chosenKey && finalVal !== "confirmed"
      ? lang === "te"
        ? `${dateLabel} నాటి మీ రిపోర్ట్ ప్రకారం (${label} ${finalVal}${unitJoined}):`
        : `Based on your report of ${dateLabel}: ${label} ${finalVal}${unitJoined}.`
      : lang === "te"
      ? `${dateLabel} నాటి మీ నిర్ధారించిన రిపోర్ట్ ప్రకారం:`
      : `Based on your confirmed report of ${dateLabel}.`;

  const staleText = isStale
    ? lang === "te"
      ? `ఈ రిపోర్ట్ (${dateLabel}) 90 రోజుల కంటే పాతది — కొత్త పరీక్ష చేయించుకోవాలని సూచిస్తున్నాము.`
      : `Your report from ${dateLabel} is over 90 days old — consider a fresh test while we apply these values cautiously.`
    : undefined;

  return {
    hasConfirmedReport: true,
    provenance: {
      sourceDocId: entry?.documentId || sourceDocId,
      labKey: chosenKey || "document",
      value: finalVal,
      unit: finalUnit.trim() || undefined,
      measuredAt,
      isStale,
    },
    citationText,
    staleText,
  };
}

/**
 * Check critical thresholds in profile labs to escalate to doctor guidance.
 */
export function findCriticalLabAlert(profile: UserProfile | null, lang: LangCode): string | null {
  if (!profile?.labs) return null;
  if (typeof profile.labs.fastingSugar === "number" && profile.labs.fastingSugar >= 300) {
    return lang === "te"
      ? `మీ రిపోర్ట్‌లో ఫాస్టింగ్ షుగర్ ${profile.labs.fastingSugar} mg/dL చాలా ఎక్కువగా ఉంది. దయచేసి వెంటనే మీ డాక్టర్‌ను సంప్రదించండి.`
      : `Your report shows fasting glucose ${profile.labs.fastingSugar} mg/dL, which is critically high. Please contact your doctor.`;
  }
  if (profile.labs.bp) {
    const [sys, dia] = profile.labs.bp.split("/").map(Number);
    if ((sys && sys >= 180) || (dia && dia >= 120)) {
      return lang === "te"
        ? `మీ రిపోర్ట్‌లో బీపీ ${profile.labs.bp} mmHg చాలా ఎక్కువగా ఉంది. దయచేసి వెంటనే మీ డాక్టర్‌ను సంప్రదించండి.`
        : `Your report shows BP ${profile.labs.bp} mmHg, which is critically high. Please contact your doctor.`;
    }
  }
  return null;
}

/**
 * Build structured answers for voice/text intents about uploaded health records.
 */
export function buildHealthRecordQueryAnswer(
  intentName: HealthRecordIntentName,
  query: string,
  profile: UserProfile | null,
  lang: LangCode,
  now = Date.now()
): {
  spokenText: string;
  romanizedText?: string;
  sourceDocId?: string;
  navigateToRecords?: boolean;
  isCritical?: boolean;
} {
  if (intentName === "report_upload") {
    return {
      spokenText:
        lang === "te"
          ? "హెల్త్ రికార్డ్స్ ట్యాబ్ తెరుస్తున్నాను. మీరు కెమెరాతో ఫోటో తీయవచ్చు లేదా ఫైల్ అప్లోడ్ చేయవచ్చు."
          : "Opening Health Records. You can scan your report with the camera or upload a file.",
      romanizedText:
        lang === "te"
          ? "Health Records tab terustunnanu. Camera tho photo teeyochu leda file upload cheyochu."
          : undefined,
      navigateToRecords: true,
    };
  }

  const confirmedDocs = (profile?.documents || []).filter((d) => d.status === "confirmed");
  const latestDoc = confirmedDocs[0];
  const sourceDocId = profile?.labsSource?.documentId || latestDoc?.id;

  if (!sourceDocId) {
    const noRep =
      lang === "te"
        ? "మీరు ఇంకా ఏ ఆరోగ్య రిపోర్ట్‌నూ నిర్ధారించలేదు. రికార్డ్స్ ట్యాబ్‌లో మీ రిపోర్ట్‌ను జతచేయండి లేదా నమూనా రిపోర్ట్ ప్రయత్నించండి."
        : "I don't have a confirmed health report yet. Open the Records tab to upload a report or try a sample report.";
    return {
      spokenText: noRep,
      romanizedText:
        lang === "te"
          ? "Meeru inka health report confirm cheyaledu. Records tab lo report add cheyandi."
          : undefined,
    };
  }

  const measuredAt = profile?.labsSource?.measuredAt || latestDoc?.documentDate;
  const dateText = formatShortDate(measuredAt, lang);
  const stale = isReportStale90Days(measuredAt, now);
  const staleSuffix = stale
    ? lang === "te"
      ? ` గమనిక: ఈ పరీక్ష ${dateText} నాటిది (90 రోజులు దాటింది), కొత్త పరీక్ష చేయించుకోండి.`
      : ` Note: this test from ${dateText} is over 90 days old — consider getting a fresh test.`
    : "";

  if (intentName === "report_last_date") {
    const msg =
      lang === "te"
        ? `మీ చివరి నిర్ధారించిన రిపోర్ట్ (${latestDoc?.title || "Health Report"}) తేదీ: ${dateText}.${staleSuffix}`
        : `Your last confirmed report (${latestDoc?.title || "Health Report"}) is dated ${dateText}.${staleSuffix}`;
    return {
      spokenText: msg,
      romanizedText: lang === "te" ? `Mee last confirmed report date: ${dateText}.` : undefined,
      sourceDocId,
    };
  }

  if (intentName === "report_lab_query") {
    const low = query.toLowerCase();
    const labs = profile?.labs || {};
    const labKeys = profile?.labsSource?.labKeys || {};

    let targetKey: "hba1c" | "fastingSugar" | "ldl" | "bp" = "hba1c";
    if (/(sugar|glucose|fbs|షుగర్)/i.test(low)) targetKey = "fastingSugar";
    else if (/(ldl|cholesterol|కొలెస్ట్రాల్)/i.test(low)) targetKey = "ldl";
    else if (/(bp|blood\s*pressure|బీపీ)/i.test(low)) targetKey = "bp";

    const val = labKeys[targetKey]?.value ?? labs[targetKey];
    if (val === undefined) {
      const missingMsg =
        lang === "te"
          ? `${dateText} నాటి మీ రిపోర్ట్‌లో ${LAB_DISPLAY_LABELS[targetKey].te} విలువ లేదు. రికార్డ్స్ ట్యాబ్‌లో వివరాలను చూడండి.`
          : `I don't see a confirmed ${LAB_DISPLAY_LABELS[targetKey].en} value in your ${dateText} report.`;
      return { spokenText: missingMsg, sourceDocId };
    }

    const unit =
      targetKey === "hba1c"
        ? "%"
        : targetKey === "bp"
        ? " mmHg"
        : " mg/dL";
    const msg =
      lang === "te"
        ? `${dateText} నాటి మీ రిపోర్ట్ ప్రకారం, మీ ${LAB_DISPLAY_LABELS[targetKey].te} విలువ ${val}${unit}.${staleSuffix}`
        : `Based on your report of ${dateText}, your latest ${LAB_DISPLAY_LABELS[targetKey].en} is ${val}${unit}.${staleSuffix}`;
    return {
      spokenText: msg,
      romanizedText:
        lang === "te"
          ? `${dateText} report prakaram, mee ${LAB_DISPLAY_LABELS[targetKey].en}: ${val}${unit}.`
          : undefined,
      sourceDocId,
    };
  }

  // report_summary
  const criticalAlert = findCriticalLabAlert(profile, lang);
  const partsEn: string[] = [];
  const partsTe: string[] = [];
  const labs = profile?.labs || {};

  if (labs.hba1c !== undefined) {
    const statusEn = labs.hba1c >= 6.5 ? "above range" : labs.hba1c >= 5.7 ? "borderline" : "in range";
    const statusTe = labs.hba1c >= 6.5 ? "ఎక్కువగా ఉంది" : "సాధారణ స్థాయిలో ఉంది";
    partsEn.push(`HbA1c ${labs.hba1c}% (${statusEn})`);
    partsTe.push(`HbA1c ${labs.hba1c}% (${statusTe})`);
  }
  if (labs.fastingSugar !== undefined) {
    const statusEn = labs.fastingSugar > 125 ? "high" : labs.fastingSugar >= 100 ? "borderline" : "in range";
    const statusTe = labs.fastingSugar > 125 ? "ఎక్కువగా ఉంది" : "నియంత్రణలో ఉంది";
    partsEn.push(`Fasting sugar ${labs.fastingSugar} mg/dL (${statusEn})`);
    partsTe.push(`ఉదయం షుగర్ ${labs.fastingSugar} mg/dL (${statusTe})`);
  }
  if (labs.ldl !== undefined) {
    const statusEn = labs.ldl > 100 ? "above target" : "in range";
    const statusTe = labs.ldl > 100 ? "ఎక్కువగా ఉంది" : "నియంత్రణలో ఉంది";
    partsEn.push(`LDL ${labs.ldl} mg/dL (${statusEn})`);
    partsTe.push(`LDL కొలెస్ట్రాల్ ${labs.ldl} mg/dL (${statusTe})`);
  }
  if (labs.bp) {
    partsEn.push(`BP ${labs.bp} mmHg`);
    partsTe.push(`బీపీ ${labs.bp} mmHg`);
  }

  const disclaimerEn = "This is not a diagnosis. Please discuss with your doctor.";
  const disclaimerTe = "ఇది వైద్య నిర్ధారణ కాదు. దయచేసి మీ డాక్టర్‌తో చర్చించండి.";

  if (lang === "te") {
    const summary = partsTe.length > 0 ? partsTe.join(", ") : "కీలక విలువలు నమోదయ్యాయి";
    const dietAdvice =
      (labs.hba1c && labs.hba1c >= 7.5) || (labs.fastingSugar && labs.fastingSugar >= 140)
        ? " ఆహారంలో తెల్ల అన్నం, తీపి తగ్గించి కూరగాయలు, రాగి లేదా చపాతీ మితంగా తీసుకోండి."
        : " తక్కువ ఉప్పు, తక్కువ నూనెతో సమతుల్య ఆహారం తీసుకోండి.";
    return {
      spokenText: `${criticalAlert ? criticalAlert + " " : ""}${dateText} నాటి మీ రిపోర్ట్ ప్రకారం: ${summary}.${dietAdvice}${staleSuffix} ${disclaimerTe}`,
      romanizedText: `${dateText} report: ${partsEn.join(", ")}. Idi doctor salahaku badulu kaadu.`,
      sourceDocId,
      isCritical: Boolean(criticalAlert),
    };
  }

  const summary = partsEn.length > 0 ? partsEn.join(", ") : "confirmed health details";
  const dietAdvice =
    (labs.hba1c && labs.hba1c >= 7.5) || (labs.fastingSugar && labs.fastingSugar >= 140)
      ? " For meals, limit refined carbs and white rice, and prefer high-fiber rotis with vegetables and dal."
      : " Keep salt and saturated fats low with balanced whole foods.";

  return {
    spokenText: `${criticalAlert ? criticalAlert + " " : ""}Based on your report of ${dateText}: ${summary}.${dietAdvice}${staleSuffix} ${disclaimerEn}`,
    sourceDocId,
    isCritical: Boolean(criticalAlert),
  };
}
