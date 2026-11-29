import { runDietPipeline } from "@/lib/dietEngine";
import type {
  ExtractedProfileDraft,
  ProfileExtractor,
  ReasoningProvider,
  ReasoningRequest,
  ReasoningResponse,
  SttProvider,
  SttResult,
  TtsProvider,
  TtsResult,
} from "./types";

/**
 * Keyless browser STT placeholder (client invokes window.SpeechRecognition directly).
 */
export class BrowserSttProvider implements SttProvider {
  readonly name = "browser-web-speech";
  isConfigured(): boolean {
    return typeof window !== "undefined";
  }
  async transcribe(_audio: Blob, languageCode: string): Promise<SttResult> {
    return {
      transcript: "",
      languageCode,
      confidence: 0,
      provider: this.name,
    };
  }
}

/**
 * Keyless browser TTS placeholder (client invokes window.speechSynthesis directly).
 */
export class BrowserTtsProvider implements TtsProvider {
  readonly name = "browser-speech-synthesis";
  isConfigured(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }
  async synthesize(): Promise<TtsResult> {
    return {
      usedFallbackNotice: false,
      provider: this.name,
    };
  }
}

/**
 * Deterministic rules-based reasoning provider (zero keys required).
 */
export class RulesReasoningProvider implements ReasoningProvider {
  readonly name = "local-rules-engine";
  isConfigured(): boolean {
    return true;
  }
  async reason(req: ReasoningRequest): Promise<ReasoningResponse> {
    const out = runDietPipeline(req.query, req.profile, req.lang, req.context);
    return {
      result: out.result ?? {
        verdict: "limit",
        reason: out.spokenText,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: Boolean(out.usedUnknownFood),
        rulesNotice: "Prototype rules, to be reviewed by a dietitian",
      },
      spokenText: out.spokenText,
      foodName: out.foodName,
      provider: this.name,
    };
  }
}

/**
 * Deterministic local parser for voice-dictated or pasted text profile data (no LLM key needed).
 */
export function extractProfileLocally(text: string): ExtractedProfileDraft {
  const low = text.toLowerCase();
  const conditions: Array<"diabetes" | "hypertension" | "high_cholesterol"> = [];
  if (/(diabet|sugar|madhumeh|madhumeham|షుగర్|डायबिटीज|मधुमेह)/.test(low)) {
    conditions.push("diabetes");
  }
  if (/(hypertension|blood pressure|\bbp\b|high bp|रक्तचाप|బీపీ)/.test(low)) {
    conditions.push("hypertension");
  }
  if (/(cholesterol|\bldl\b|कोलेस्ट्रॉल|కొలెస్ట్రాల్)/.test(low)) {
    conditions.push("high_cholesterol");
  }

  const hba1cMatch = low.match(/hba1c[^0-9]*([0-9]+(?:\.[0-9]+)?)/i);
  const fastingMatch = low.match(/(?:fasting|fbs|sugar)[^0-9]*([0-9]{2,3})/i);
  const ldlMatch = low.match(/ldl[^0-9]*([0-9]{2,3})/i);
  const bpMatch = low.match(/\b([12]?[0-9]{2}\s*\/\s*[0-9]{2,3})\b/);

  const meds: string[] = [];
  const knownMeds = [
    "metformin",
    "glimepiride",
    "insulin",
    "amlodipine",
    "telmisartan",
    "losartan",
    "atorvastatin",
    "rosuvastatin",
    "aspirin",
  ];
  for (const m of knownMeds) {
    const medRx = new RegExp(`(${m}(?:\\s+\\d+\\s*mg)?)`, "i");
    const hit = text.match(medRx);
    if (hit) meds.push(hit[1]);
  }

  const allergies: string[] = [];
  const knownAllergens = ["peanut", "nuts", "almond", "milk", "dairy", "gluten", "wheat", "egg", "fish"];
  for (const a of knownAllergens) {
    if (low.includes(a)) allergies.push(a);
  }

  return {
    conditions,
    medications: meds,
    labs: {
      hba1c: hba1cMatch ? parseFloat(hba1cMatch[1]) : undefined,
      fastingSugar: fastingMatch ? parseInt(fastingMatch[1], 10) : undefined,
      ldl: ldlMatch ? parseInt(ldlMatch[1], 10) : undefined,
      bp: bpMatch ? bpMatch[1].replace(/\s+/g, "") : undefined,
    },
    allergies,
    doctorNotes: text.trim(),
    provider: "local-parser",
  };
}

export class LocalProfileExtractor implements ProfileExtractor {
  readonly name = "local-profile-parser";
  isConfigured(): boolean {
    return true;
  }
  async extract(input: { text?: string; imageBase64?: string }): Promise<ExtractedProfileDraft> {
    if (input.imageBase64 && !input.text) {
      throw new Error("key_not_set");
    }
    return extractProfileLocally(input.text || "");
  }
}
