import type { LangCode } from "@/i18n";
import type { UserProfile } from "@/lib/profileStore";
import type { RulesResult } from "@/lib/rulesEngine";

export interface SttResult {
  transcript: string;
  languageCode: string;
  confidence: number;
  provider: string;
}

export interface SttProvider {
  readonly name: string;
  isConfigured(): boolean;
  transcribe(audio: Blob, languageCode: string): Promise<SttResult>;
}

export interface TtsResult {
  audioBase64?: string;
  mimeType?: string;
  usedFallbackNotice?: boolean;
  provider: string;
}

export interface TtsProvider {
  readonly name: string;
  isConfigured(): boolean;
  synthesize(text: string, languageCode: string, pace?: number): Promise<TtsResult>;
}

export interface ConversationContextTurn {
  question: string;
  foodName: string;
  verdict: string;
  portion: string;
}

export interface ReasoningRequest {
  query: string;
  profile: UserProfile | null;
  lang: LangCode;
  context: ConversationContextTurn[];
}

export interface ReasoningResponse {
  result: RulesResult;
  spokenText: string;
  foodName: string;
  provider: string;
}

export interface ReasoningProvider {
  readonly name: string;
  isConfigured(): boolean;
  reason(req: ReasoningRequest): Promise<ReasoningResponse>;
}

export interface ExtractedProfileDraft {
  name?: string;
  conditions: Array<"diabetes" | "hypertension" | "high_cholesterol">;
  medications: string[];
  labs: {
    hba1c?: number;
    fastingSugar?: number;
    ldl?: number;
    bp?: string;
  };
  allergies: string[];
  doctorNotes: string;
  provider: string;
}

export interface ProfileExtractor {
  readonly name: string;
  isConfigured(): boolean;
  extract(input: { text?: string; imageBase64?: string }): Promise<ExtractedProfileDraft>;
}
