import { NextRequest, NextResponse } from "next/server";
import { SarvamSttProvider } from "@/lib/providers/sarvamProviders";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const provider = new SarvamSttProvider();
  if (!provider.isConfigured()) {
    return NextResponse.json(
      {
        error: "key_not_set",
        message: "SARVAM_API_KEY is not set. Using browser Web Speech fallback.",
      },
      { status: 501 }
    );
  }

  try {
    const form = await req.formData();
    const audio = form.get("file");
    const languageCode = String(form.get("languageCode") || "en-IN");
    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: "missing_audio" }, { status: 400 });
    }
    const result = await provider.transcribe(audio, languageCode);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "STT error";
    console.error("[/api/stt error]", message);
    return NextResponse.json(
      { error: "stt_error", message },
      { status: 500 }
    );
  }
}
