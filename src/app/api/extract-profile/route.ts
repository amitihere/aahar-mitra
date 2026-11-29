import { NextRequest, NextResponse } from "next/server";
import { LlmProfileExtractor } from "@/lib/providers/llmProviders";
import { extractProfileLocally } from "@/lib/providers/keylessProviders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { text?: string; imageBase64?: string };
  const llmExtractor = new LlmProfileExtractor();

  if (!llmExtractor.isConfigured()) {
    // If text was provided (e.g. voice dictation or .txt file), still extract locally,
    // while flagging clearly that LLM_API_KEY is not set for photo/report OCR.
    const localDraft = body.text ? extractProfileLocally(body.text) : null;
    return NextResponse.json(
      {
        error: "key_not_set",
        message: "LLM_API_KEY is not set. Please review or enter fields manually.",
        draft: localDraft,
      },
      { status: 501 }
    );
  }

  try {
    const draft = await llmExtractor.extract(body);
    return NextResponse.json({ draft, keyNotSet: false });
  } catch (err) {
    return NextResponse.json(
      {
        error: "extraction_failed",
        message: err instanceof Error ? err.message : "Extraction failed",
      },
      { status: 500 }
    );
  }
}
