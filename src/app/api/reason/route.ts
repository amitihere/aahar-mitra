import { NextRequest, NextResponse } from "next/server";
import { LlmReasoningProvider } from "@/lib/providers/llmProviders";
import { RulesReasoningProvider } from "@/lib/providers/keylessProviders";
import type { ReasoningRequest } from "@/lib/providers/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as ReasoningRequest;
  const llm = new LlmReasoningProvider();

  if (!llm.isConfigured()) {
    const fallback = new RulesReasoningProvider();
    const result = await fallback.reason(body);
    return NextResponse.json({
      ...result,
      keyNotSet: true,
      message: "LLM_API_KEY is not set. Using deterministic rules engine.",
    });
  }

  try {
    const result = await llm.reason(body);
    return NextResponse.json({ ...result, keyNotSet: false });
  } catch (err) {
    // Fall back gracefully to deterministic rules engine if LLM fails
    const fallback = new RulesReasoningProvider();
    const result = await fallback.reason(body);
    return NextResponse.json({
      ...result,
      fallbackReason: err instanceof Error ? err.message : "LLM error",
    });
  }
}
