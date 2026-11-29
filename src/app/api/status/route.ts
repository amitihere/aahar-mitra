import { NextResponse } from "next/server";
import { SarvamSttProvider, SarvamTtsProvider } from "@/lib/providers/sarvamProviders";
import { LlmProfileExtractor, LlmReasoningProvider } from "@/lib/providers/llmProviders";

export const dynamic = "force-dynamic";

export async function GET() {
  const sarvamStt = new SarvamSttProvider();
  const sarvamTts = new SarvamTtsProvider();
  const llmReason = new LlmReasoningProvider();
  const llmExtract = new LlmProfileExtractor();

  return NextResponse.json({
    sarvamConfigured: sarvamStt.isConfigured() && sarvamTts.isConfigured(),
    llmConfigured: llmReason.isConfigured() && llmExtract.isConfigured(),
    providers: {
      stt: sarvamStt.isConfigured() ? sarvamStt.name : "browser-web-speech (SARVAM_API_KEY key not set)",
      tts: sarvamTts.isConfigured() ? sarvamTts.name : "browser-speech-synthesis (SARVAM_API_KEY key not set)",
      reasoning: llmReason.isConfigured() ? llmReason.name : "local-rules-engine (LLM_API_KEY key not set)",
      extractor: llmExtract.isConfigured() ? llmExtract.name : "local-manual-fallback (LLM_API_KEY key not set)",
    },
  });
}
