import type { SttProvider, SttResult, TtsProvider, TtsResult } from "./types";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

const VALID_SARVAM_STT_LANGUAGES = new Set([
  "unknown", "hi-IN", "bn-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN",
  "ta-IN", "te-IN", "en-IN", "gu-IN", "as-IN", "ur-IN", "ne-IN", "kok-IN",
  "ks-IN", "sd-IN", "sa-IN", "sat-IN", "mni-IN", "brx-IN", "mai-IN", "doi-IN"
]);

function normalizeSarvamSttLanguage(code?: string): string {
  if (!code) return "unknown";
  const trimmed = code.trim();
  if (VALID_SARVAM_STT_LANGUAGES.has(trimmed)) return trimmed;
  const prefix = trimmed.split(/[-_]/)[0].toLowerCase();
  switch (prefix) {
    case "te": return "te-IN";
    case "hi": return "hi-IN";
    case "ta": return "ta-IN";
    case "kn": return "kn-IN";
    case "bn": return "bn-IN";
    case "mr": return "mr-IN";
    case "ml": return "ml-IN";
    case "gu": return "gu-IN";
    case "pa": return "pa-IN";
    case "en": return "en-IN";
    default: return "unknown";
  }
}

function normalizeSarvamTtsLanguage(code?: string): string {
  if (!code) return "en-IN";
  const prefix = code.split(/[-_]/)[0].toLowerCase();
  switch (prefix) {
    case "te": return "te-IN";
    case "hi": return "hi-IN";
    case "ta": return "ta-IN";
    case "kn": return "kn-IN";
    case "bn": return "bn-IN";
    case "mr": return "mr-IN";
    case "ml": return "ml-IN";
    case "gu": return "gu-IN";
    case "pa": return "pa-IN";
    default: return "en-IN";
  }
}

/**
 * Optional Sarvam AI STT provider (active only when SARVAM_API_KEY is configured).
 * Docs: POST https://api.sarvam.ai/speech-to-text (model: saaras:v4, mode: codemix)
 */
export class SarvamSttProvider implements SttProvider {
  readonly name = "sarvam-saaras-v4";

  constructor(private readonly apiKey: string | undefined = process.env.SARVAM_API_KEY) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async transcribe(audio: Blob, languageCode: string): Promise<SttResult> {
    if (!this.isConfigured()) {
      throw new Error("key_not_set: SARVAM_API_KEY is not configured");
    }

    const targetLang = normalizeSarvamSttLanguage(languageCode);
    const rawType = (audio.type || "").split(";")[0].trim().toLowerCase();
    const cleanType = rawType && rawType.startsWith("audio/") ? rawType : "audio/webm";
    const ext = cleanType.includes("mp4")
      ? "mp4"
      : cleanType.includes("ogg")
      ? "ogg"
      : cleanType.includes("wav")
      ? "wav"
      : "webm";

    const cleanBlob = new Blob([audio], { type: cleanType });

    const form = new FormData();
    form.append("file", cleanBlob, `recording.${ext}`);
    form.append("model", "saaras:v4");
    form.append("mode", "codemix");
    form.append("language_code", targetLang);

    const res = await fetch(SARVAM_STT_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": this.apiKey!,
      },
      body: form,
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sarvam STT failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      transcript?: string;
      language_code?: string;
      language_probability?: number;
    };

    return {
      transcript: data.transcript ?? "",
      languageCode: data.language_code ?? targetLang,
      confidence: data.language_probability ?? 0.9,
      provider: this.name,
    };
  }
}

function getBulbulSpeakerForLang(langCode: string): string {
  const prefix = langCode.split("-")[0].toLowerCase();
  switch (prefix) {
    case "te":
    case "ta":
    case "kn":
    case "ml":
      return "kavitha";
    case "hi":
    case "mr":
    case "bn":
    case "gu":
      return "priya";
    default:
      return "kavitha";
  }
}

/**
 * Optional Sarvam AI Bulbul TTS provider (active only when SARVAM_API_KEY is configured).
 * Docs: POST https://api.sarvam.ai/text-to-speech (model: bulbul:v3)
 */
export class SarvamTtsProvider implements TtsProvider {
  readonly name = "sarvam-bulbul-v3";

  constructor(private readonly apiKey: string | undefined = process.env.SARVAM_API_KEY) {}

  isConfigured(): boolean {
    return Boolean(this.apiKey && this.apiKey.trim().length > 0);
  }

  async synthesize(text: string, languageCode: string, pace = 0.9): Promise<TtsResult> {
    if (!this.isConfigured()) {
      throw new Error("key_not_set: SARVAM_API_KEY is not configured");
    }

    const targetLang = normalizeSarvamTtsLanguage(languageCode);
    const speaker = getBulbulSpeakerForLang(targetLang);

    const res = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": this.apiKey!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        language_code: targetLang,
        model: "bulbul:v3",
        speaker,
        pace: Math.min(2.0, Math.max(0.5, pace)),
        output_audio_codec: "wav",
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sarvam TTS failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { audios?: string[] };
    return {
      audioBase64: data.audios?.[0],
      mimeType: "audio/wav",
      provider: this.name,
    };
  }
}
