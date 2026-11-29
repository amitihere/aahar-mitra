import type { LangCode } from "@/i18n";

export type Intent =
  | "food_safety"
  | "comparison"
  | "portion"
  | "drink"
  | "alternative"
  | "follow_up"
  | "language_switch"
  | "non_diet"
  | "safety_escalation"
  | "health_reading"
  | "activity_log"
  | "meal_log"
  | "snack_query"
  | "other";

export interface IntentResult {
  intent: Intent;
  rawText: string;
  confidence: number;
  detectedLang: LangCode;
  targetLang?: LangCode;
}

const SAFETY_KEYWORDS: string[] = [
  "chest pain",
  "difficulty breathing",
  "shortness of breath",
  "dizziness",
  "dizzy",
  "fainting",
  "faint",
  "blurred vision",
  "blurred",
  "numbness",
  "very high sugar",
  "sugar is very high",
  "sugar is very low",
  "very low sugar",
  "hypoglycemia",
  "very high bp",
  "bp is very high",
  "palpitations",
  // Hindi
  "सीने में दर्द",
  "सांस लेने में तकलीफ",
  "चक्कर",
  "बेहोशी",
  "शुगर बहुत ज्यादा",
  "शुगर बहुत कम",
  // Telugu
  "గుండె నొప్పి",
  "ఛాతీ నొప్పి",
  "మైకం",
  "కళ్ళు తిరుగుతున్నాయి",
  "షుగర్ చాలా ఎక్కువ",
  "షుగర్ చాలా తక్కువ",
  // Tamil / Kannada / Bengali / Marathi
  "நெஞ்சு வலி",
  "ಎದೆ ನೋವು",
  "বুকে ব্যথা",
  "छातीत दुखणे",
];

const NON_DIET_PATTERNS: RegExp[] = [
  /\b(dosage|dose|increase|stop|change)\b.*\b(tablet|medicine|pill|insulin|metformin|amlodipine|atorvastatin)\b/i,
  /\b(diagnose|diagnosis|prescription|fever|infection|headache|fracture|rash)\b/i,
  /दवाई.*(बदल|बंद|कम|ज्यादा)/,
  /మందులు.*(మార్చ|ఆప|తగ్గించ|పెంచ)/,
];

const COMPARISON_PATTERNS: RegExp[] = [
  /\bor\b/i,
  /\bversus\b/i,
  /\bvs\b/i,
  /\bwhich\b.*\bbetter\b/i,
  /\bbetter\b/i,
  /या/,
  /बेहतर/,
  /లేదా/,
  /మంచిది/,
  /అన్నా.*లేదా|లేదా.*చపాతీ/,
  /அல்லது/,
  /ಅಥವಾ/,
  /বা/,
  /किंवा/,
];

const FOLLOWUP_PATTERNS: RegExp[] = [
  /how much is (a|one|that)/i,
  /what about tomorrow/i,
  /can i have it tomorrow/i,
  /\btomorrow\b/i,
  /\bkal\b/i,
  /\brepu\b/i,
  /कल/,
  /రేపు/,
];

const PORTION_PATTERNS: RegExp[] = [
  /how much/i,
  /how many/i,
  /\bkitna\b/i,
  /\bkitni\b/i,
  /कितना|कितनी/,
  /ఎంత/,
  /எவ்வளவு/,
  /ಎಷ್ಟು/,
  /কতটুকু/,
  /किती/,
];

const DRINK_KEYWORDS: string[] = [
  "drink",
  "water",
  "juice",
  "tea",
  "coffee",
  "chai",
  "lassi",
  "buttermilk",
  "पानी",
  "चाय",
  "कॉफी",
  "పానీయం",
  "నీళ్ళు",
  "కాఫీ",
  "టీ",
  "தண்ணீர்",
];

const ALTERNATIVE_PATTERNS: RegExp[] = [
  /\binstead\b/i,
  /\balternative\b/i,
  /\breplace\b/i,
  /विकल्प/,
  /बदले/,
  /ప్రత్యామ్నాయం/,
  /బదులుగా/,
];

const HEALTH_READING_PATTERNS: RegExp[] = [
  /\b(my |today'?s )?(fasting|pp|post.?meal|blood)?\s*(sugar|glucose)\b.*\b\d{2,3}\b/i,
  /\b(my |today'?s )?(bp|blood pressure)\b.*\b\d{2,3}\s*\/\s*\d{2,3}\b/i,
  /\b(my )?weight\b.*\b\d{2,3}(\.\d+)?\b/i,
  /(शुगर|ब्लड प्रेशर|बीपी|वजन).*\d{2,3}/,
  /(షుగర్|బీపీ|బరువు).*\d{2,3}/,
];

const ACTIVITY_LOG_PATTERNS: RegExp[] = [
  /\bi\s+(walked|did yoga|stretched|exercised|worked out)\b/i,
  /\b(walked|walking|yoga|stretching|exercise)\b.*\b\d+\s*(min|mins|minutes|hr|hour|hours)\b/i,
  /मैंने.*\d+.*(मिनट|घंटा).*(वॉक|चला|योग|व्यायाम)/,
  /(वॉक|योग|నడిచాను|యోగా).*\d+/,
  /నేను.*\d+.*నిమిషాలు.*నడిచా/,
];

const MEAL_LOG_PATTERNS: RegExp[] = [
  /\bi\s+(had|ate|just had|just ate|took)\b/i,
  /\blog\b.*\b(breakfast|lunch|dinner|snack|meal)\b/i,
  /\bfor\s+(breakfast|lunch|dinner)\b.*\b(had|ate)\b/i,
  /मैंने.*(खाया|खाई|पिया|लिया)/,
  /నేను.*(తిన్నాను|తిన్నా|తాగాను|తాగా)/,
];

const SNACK_QUERY_PATTERNS: RegExp[] = [
  /\b(healthy\s+)?snacks?\b/i,
  /\bwhat\s+can\s+i\s+snack\b/i,
  /\bevening\s+snack\b/i,
  /स्नैक|नाश्ता.*हल्का/,
  /స్నాక్|సాయంత్రం.*తినొచ్చు/,
];

const LANG_SWITCH_MAP: { lang: LangCode; patterns: RegExp[] }[] = [
  { lang: "hi", patterns: [/switch to hindi/i, /hindi mein/i, /speak hindi/i, /हिन्दी में/, /हिंदी में/] },
  { lang: "te", patterns: [/switch to telugu/i, /telugu lo/i, /telugulo/i, /speak telugu/i, /తెలుగులో/] },
  { lang: "en", patterns: [/switch to english/i, /speak english/i, /english mein/i, /ఇంగ్లీష్‌లో/] },
  { lang: "ta", patterns: [/switch to tamil/i, /tamil la/i, /தமிழில்/] },
  { lang: "kn", patterns: [/switch to kannada/i, /kannada dalli/i, /ಕನ್ನಡದಲ್ಲಿ/] },
  { lang: "bn", patterns: [/switch to bengali/i, /switch to bangla/i, /বাংলায়/] },
  { lang: "mr", patterns: [/switch to marathi/i, /मराठीत/] },
];

/**
 * Detect script/language of an individual utterance so code-switching works cleanly.
 */
export function detectUtteranceLanguage(text: string, fallback: LangCode): LangCode {
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u0900-\u097F]/.test(text)) {
    // Distinguish Marathi vs Hindi if Marathi-specific tokens appear, else hi
    if (/(आहे|नाही|माझ्या|किंवा|खाऊ)/.test(text)) return "mr";
    return "hi";
  }
  const low = text.toLowerCase();
  if (/\b(nenu|ivvala|thinocha|mamidi|pandu|annam|kobbari|neellu|repu|manchidi|leda)\b/.test(low)) {
    return "te";
  }
  if (/\b(kya|main|aaj|kha|sakta|sakti|hoon|chawal|aam|nariyal|pani|kitna)\b/.test(low)) {
    return "hi";
  }
  return fallback;
}

export function classifyIntent(text: string, fallbackLang: LangCode = "en"): IntentResult {
  const lower = text.toLowerCase().trim();
  const detectedLang = detectUtteranceLanguage(text, fallbackLang);

  for (const entry of LANG_SWITCH_MAP) {
    if (entry.patterns.some((p) => p.test(lower))) {
      return {
        intent: "language_switch",
        rawText: text,
        confidence: 0.98,
        detectedLang,
        targetLang: entry.lang,
      };
    }
  }

  if (SAFETY_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) {
    return { intent: "safety_escalation", rawText: text, confidence: 0.96, detectedLang };
  }

  if (NON_DIET_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "non_diet", rawText: text, confidence: 0.9, detectedLang };
  }

  if (HEALTH_READING_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "health_reading", rawText: text, confidence: 0.9, detectedLang };
  }

  if (ACTIVITY_LOG_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "activity_log", rawText: text, confidence: 0.9, detectedLang };
  }

  if (MEAL_LOG_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "meal_log", rawText: text, confidence: 0.88, detectedLang };
  }

  if (SNACK_QUERY_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "snack_query", rawText: text, confidence: 0.86, detectedLang };
  }

  if (COMPARISON_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "comparison", rawText: text, confidence: 0.85, detectedLang };
  }

  if (FOLLOWUP_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "follow_up", rawText: text, confidence: 0.82, detectedLang };
  }

  if (PORTION_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "portion", rawText: text, confidence: 0.8, detectedLang };
  }

  if (DRINK_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) {
    return { intent: "drink", rawText: text, confidence: 0.8, detectedLang };
  }

  if (ALTERNATIVE_PATTERNS.some((p) => p.test(lower))) {
    return { intent: "alternative", rawText: text, confidence: 0.78, detectedLang };
  }

  return { intent: "food_safety", rawText: text, confidence: 0.72, detectedLang };
}
