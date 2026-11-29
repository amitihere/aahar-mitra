import { NextRequest, NextResponse } from "next/server";
import { SarvamTtsProvider } from "@/lib/providers/sarvamProviders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const provider = new SarvamTtsProvider();
  if (!provider.isConfigured()) {
    return NextResponse.json(
      {
        error: "key_not_set",
        message: "SARVAM_API_KEY is not set. Using browser speechSynthesis fallback.",
      },
      { status: 501 }
    );
  }

  try {
    const body = (await req.json()) as { text?: string; languageCode?: string; pace?: number };
    if (!body.text) {
      return NextResponse.json({ error: "missing_text" }, { status: 400 });
    }
    const result = await provider.synthesize(
      body.text,
      body.languageCode || "en-IN",
      body.pace ?? 0.9
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: "tts_error", message: err instanceof Error ? err.message : "TTS error" },
      { status: 500 }
    );
  }
}
