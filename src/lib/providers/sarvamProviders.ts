import type { SttProvider, SttResult, TtsProvider, TtsResult } from "./types";

const SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text";
const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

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

    const form = new FormData();
    form.append("file", audio, "recording.webm");
    form.append("model", "saaras:v4");
    form.append("mode", "codemix");
    if (languageCode) {
      form.append("language_code", languageCode);
    }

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
      languageCode: data.language_code ?? languageCode,
      confidence: data.language_probability ?? 0.9,
      provider: this.name,
    };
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

    const res = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": this.apiKey!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: text.slice(0, 2400),
        language_code: languageCode,
        model: "bulbul:v3",
        speaker: "shubh",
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
