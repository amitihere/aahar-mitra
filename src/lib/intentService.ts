import type { LangCode } from "@/i18n";
import type { MealSlot } from "./companionStore";
import { detectLanguage, type DetectedScriptLang } from "./languageDetector";
import { matchHealthRecordIntent } from "@/features/health-records/domain/grounding"; // [health-records]

export type Intent =
  | "greeting"
  | "thanks"
  | "meal_suggestion"
  | "quantity"
  | "pairing"
  | "followup"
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
  | "report_summary"
  | "report_lab_query"
  | "report_upload"
  | "report_last_date"
  | "other";

export type FollowupAction =
  | "quantity"
  | "pairing"
  | "meal_switch"
  | "next_option"
  | "veg_only"
  | "no_rice"
  | "lighter"
  | "log_this";

export interface IntentResult {
  intent: Intent;
  rawText: string;
  confidence: number;
  detectedLang: LangCode;
  detectedScript: DetectedScriptLang;
  targetLang?: LangCode;
  mealSlot?: MealSlot;
  followupAction?: FollowupAction;
}

export function inferMealTimeFromClock(date = new Date()): MealSlot {
  const hour = date.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 18) return "snack";
  return "dinner";
}

export function extractMealSlotFromText(text: string): MealSlot | undefined {
  const low = text.toLowerCase();
  if (/(breakfast|tiffin|morning|udayam|ఉదయం|టిఫిన్)/.test(low)) return "breakfast";
  if (/(lunch|afternoon|madhyahnam|మధ్యాహ్నం)/.test(low)) return "lunch";
  if (/(dinner|supper|night|ratri|raatri|రాత్రి|డిన్నర్)/.test(low)) return "dinner";
  if (/(snack|evening|sayantram|సాయంత్రం|స్నాక్స్)/.test(low)) return "snack";
  return undefined;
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
  // Hindi & Hinglish
  "सीने में दर्द",
  "सांस लेने में तकलीफ",
  "चक्कर",
  "बेहोशी",
  "शुगर बहुत ज्यादा",
  "शुगर बहुत कम",
  "seene mein dard",
  "saans lene mein takleef",
  "chakkar aa raha",
  // Tamil
  "நெஞ்சு வலி",
  "மூச்சு திணறல்",
  "மயக்கம்",
  // Kannada
  "ಎದೆ ನೋವು",
  "ಉಸಿರಾಟದ ತೊಂದರೆ",
  "ತಲೆ ಸುತ್ತು",
  // Bengali
  "বুকে ব্যথা",
  "শ্বাসকষ্ট",
  "মাথা ঘোরা",
  // Marathi
  "छातीत दुखणे",
  "श्वास घेण्यास त्रास",
  "चक्कर येणे",
  // Telugu
  "గుండె నొప్పి",
  "ఛాతీ నొప్పి",
  "మైకం",
  "కళ్ళు తిరుగుతున్నాయి",
  "షుగర్ చాలా ఎక్కువ",
  "షుగర్ చాలా తక్కువ",
  "gunde noppi",
  "maikam",
];

const NON_DIET_PATTERNS: RegExp[] = [
  /\b(dosage|dose|increase|stop|change)\b.*\b(tablet|medicine|pill|insulin|metformin|amlodipine|atorvastatin)\b/i,
  /\b(diagnose|diagnosis|prescription|fever|infection|headache|fracture|rash)\b/i,
  /మందులు.*(మార్చ|ఆప|తగ్గించ|పెంచ)/,
];

const GREETING_PATTERNS: RegExp[] = [
  /^(hi|hello|hey|namaste|namaskaram|good morning|good afternoon|good evening)\b[!.\s]*$/i,
  /\bhow are you\b/i,
  /\b(ela unnav|ela unnaru|ela vunnav|ela vunnaru|bagunnava|bagunnara|em chestunnav)\b/i,
  /(ఎలా ఉన్నావు|ఎలా ఉన్నారు|బాగున్నావా|బాగున్నారా|నమస్కారం)/,
];

const THANKS_PATTERNS: RegExp[] = [
  /^(thanks|thank you|thank u|ty|dhanyavadalu|dhanyavaadalu)\b/i,
  /\b(thank you|dhanyavadalu|dhanyavaadalu)\b/i,
  /(థాంక్స్|ధన్యవాదాలు)/,
];

const MEAL_SUGGESTION_PATTERNS: RegExp[] = [
  /\bwhat\s+(to|can\s+i|should\s+i)\s+(eat|have)\b/i,
  /\b(dinner|lunch|breakfast|snack)\s+(ideas?|options?|suggestions?|plan)\b/i,
  /\blight\s+(dinner|lunch|breakfast)\b/i,
  /\b(dinner|lunch|breakfast|tiffin)\s+(ki|lo)\s+(em|emi)\s+(tinali|thinali|tinochu|thinochu)\b/i,
  /\b(em|emi)\s+(tinali|thinali|tinochu|thinochu)\b/i,
  /(ఏం తినాలి|ఏం తినొచ్చు|రాత్రి ఏం తినాలి|మధ్యాహ్నం ఏం తినాలి|ఉదయం ఏం తినాలి)/,
];

const PAIRING_PATTERNS: RegExp[] = [
  /\b(which|what)\s+(curry|sabzi|dal|side)\b/i,
  /\bwhat\s+(goes|to eat)\s+with\b/i,
  /\bwith\s+which\s+(curry|dal|side)\b/i,
  /\b(ki|tho)\s+(em|emi)\s+(curry|koora|pappu)\b/i,
  /\b(emi|em)\s+tho\b/i,
  /(ఏ కూర|దేనితో తినాలి|కూర ఏం బాగుంటుంది)/,
];

const QUANTITY_PATTERNS: RegExp[] = [
  /\bhow\s+many\b/i,
  /\bhow\s+much\b/i,
  /\bentha\b/i,
  /\benni\b/i,
  /(ఎంత|ఎన్ని)/,
];

const FOLLOWUP_NEXT_PATTERNS: RegExp[] = [
  /\b(next option|another one|another option|inkoka option|marokati|వేరే ఆప్షన్|ఇంకో ఆప్షన్)\b/i,
];
const FOLLOWUP_VEG_PATTERNS: RegExp[] = [/\b(veg only|vegetarian only|శాకాహారం మాత్రమే)\b/i];
const FOLLOWUP_NORICE_PATTERNS: RegExp[] = [/\b(no rice|without rice|అన్నం లేకుండా)\b/i];
const FOLLOWUP_LIGHTER_PATTERNS: RegExp[] = [
  /\b(lighter|less carbs|low carb|light option|తేలికపాటి)\b/i,
];
const FOLLOWUP_LOG_PATTERNS: RegExp[] = [
  /\b(i'll have this|ill have this|i will have this|log it|log this|i'll take this)\b/i,
  /\b(tinnanu|thinnanu|idi tiskunta)\b/i,
  /(ఇది తింటాను|నమోదు చేయి)/,
];
const FOLLOWUP_MEAL_SWITCH_PATTERNS: RegExp[] = [
  /^(what about|and|how about)\s+(breakfast|lunch|dinner|snack)\??$/i,
  /^(mari)\s+(breakfast|lunch|dinner|snack)\??$/i,
];

const HEALTH_READING_PATTERNS: RegExp[] = [
  /\b(my|fasting|pp|post.?meal|random|blood)?\s*(sugar|glucose|bp|blood pressure|weight|hba1c)\s*(is|was|:|=)?\s*\d{2,3}/i,
  /\b\d{2,3}\s*\/\s*\d{2,3}\b/,
  /(షుగర్|బీపీ|బరువు).*\d{2,3}/,
];

const ACTIVITY_LOG_PATTERNS: RegExp[] = [
  /\b(walk|walked|walking|yoga|stretch|stretching|exercise|workout|jog|jogged)\b/i,
  /(నడిచాను|నడక|యోగా|వ్యాయామం)/,
  /\b(nadichanu|nadaka|vyayamam)\b/i,
];

const SNACK_QUERY_PATTERNS: RegExp[] = [
  /\b(snack|snacks|hungry|craving)\b/i,
  /(చిరుతిండి|ఆకలి|స్నాక్స్)/,
];

const MEAL_LOG_PATTERNS: RegExp[] = [
  /\b(i\s+had|i\s+ate|ate|just\s+had|logged|for\s+breakfast|for\s+lunch|for\s+dinner)\b/i,
  /\b(thinnanu|tinnanu|tinna|thinna|taganu|thaganu)\b/i,
  /(తిన్నాను|తాగాను|ఉదయం తిన్నా|మధ్యాహ్నం తిన్నా|రాత్రి తిన్నా)/,
];

const COMPARISON_PATTERNS: RegExp[] = [
  /\bor\b/i,
  /\bversus\b/i,
  /\bvs\b/i,
  /\bwhich\b.*\bbetter\b/i,
  /\bbetter\b/i,
  /\bleda\b/i,
  /\bmanchidi\b/i,
  /లేదా/,
  /మంచిది/,
];

const FOLLOWUP_TOMORROW_PATTERNS: RegExp[] = [
  /what about tomorrow/i,
  /can i have it tomorrow/i,
  /\btomorrow\b/i,
  /\brepu\b/i,
  /రేపు/,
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
  "పానీయం",
  "నీళ్ళు",
  "కాఫీ",
  "టీ",
];

const ALTERNATIVE_PATTERNS: RegExp[] = [
  /\binstead\b/i,
  /\balternative\b/i,
  /\breplace\b/i,
  /ప్రత్యామ్నాయం/,
  /బదులుగా/,
];

const LANG_SWITCH_MAP: { lang: LangCode; patterns: RegExp[] }[] = [
  { lang: "te", patterns: [/switch to telugu/i, /telugu lo/i, /telugulo/i, /speak telugu/i, /తెలుగులో/] },
  { lang: "en", patterns: [/switch to english/i, /speak english/i, /english lo/i, /ఇంగ్లీష్‌లో/] },
];

export function detectUtteranceLanguage(text: string, fallback: LangCode): LangCode {
  const det = detectLanguage(text, fallback, fallback);
  return det.lang === "en" ? "en" : "te";
}

export function classifyIntent(
  text: string,
  fallbackLang: LangCode = "en",
  prevLang: LangCode = fallbackLang
): IntentResult {
  const lower = text.toLowerCase().trim();
  const det = detectLanguage(text, prevLang, fallbackLang);
  const detectedLang: LangCode = det.lang === "en" ? "en" : "te";
  const mealSlot = extractMealSlotFromText(text);

  // 1. Voice language switch
  for (const entry of LANG_SWITCH_MAP) {
    if (entry.patterns.some((p) => p.test(lower))) {
      return {
        intent: "language_switch",
        rawText: text,
        confidence: 0.98,
        detectedLang: entry.lang,
        detectedScript: entry.lang,
        targetLang: entry.lang,
      };
    }
  }

  // 2. Medical safety escalation
  if (SAFETY_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) {
    return {
      intent: "safety_escalation",
      rawText: text,
      confidence: 0.96,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  // 3. Non-diet / out-of-scope medical questions
  if (NON_DIET_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "non_diet",
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  // [health-records] Report summary, lab value, upload, and test date intents
  const hrMatch = matchHealthRecordIntent(text, detectedLang, det.lang);
  if (hrMatch) return hrMatch;

  // 4. Greeting & Thanks BEFORE food matching
  if (GREETING_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "greeting",
      rawText: text,
      confidence: 0.96,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (THANKS_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "thanks",
      rawText: text,
      confidence: 0.95,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  // 5. Follow-up refinement / logging intents
  if (FOLLOWUP_LOG_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "log_this",
      rawText: text,
      confidence: 0.92,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_NEXT_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "next_option",
      rawText: text,
      confidence: 0.92,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_VEG_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "veg_only",
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_NORICE_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "no_rice",
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_LIGHTER_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "lighter",
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_MEAL_SWITCH_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "followup",
      followupAction: "meal_switch",
      mealSlot,
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  // 6. Meal suggestion, Pairing, Quantity BEFORE food matching
  if (MEAL_SUGGESTION_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "meal_suggestion",
      mealSlot,
      rawText: text,
      confidence: 0.93,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (PAIRING_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "pairing",
      mealSlot,
      rawText: text,
      confidence: 0.91,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (QUANTITY_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "quantity",
      mealSlot,
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  // 7. All-day companion logging & snack finder
  if (HEALTH_READING_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "health_reading",
      rawText: text,
      confidence: 0.9,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (ACTIVITY_LOG_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "activity_log",
      rawText: text,
      confidence: 0.88,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (SNACK_QUERY_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "snack_query",
      rawText: text,
      confidence: 0.86,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (MEAL_LOG_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "meal_log",
      mealSlot,
      rawText: text,
      confidence: 0.86,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (COMPARISON_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "comparison",
      mealSlot,
      rawText: text,
      confidence: 0.85,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (FOLLOWUP_TOMORROW_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "follow_up",
      rawText: text,
      confidence: 0.82,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (DRINK_KEYWORDS.some((k) => lower.includes(k.toLowerCase()))) {
    return {
      intent: "drink",
      rawText: text,
      confidence: 0.8,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  if (ALTERNATIVE_PATTERNS.some((p) => p.test(lower))) {
    return {
      intent: "alternative",
      rawText: text,
      confidence: 0.78,
      detectedLang,
      detectedScript: det.lang,
    };
  }

  return {
    intent: "food_safety",
    mealSlot,
    rawText: text,
    confidence: 0.72,
    detectedLang,
    detectedScript: det.lang,
  };
}
