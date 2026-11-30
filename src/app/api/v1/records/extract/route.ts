import { NextRequest, NextResponse } from "next/server";
import { ExtractionResultSchema } from "@/features/health-records/domain/types";

export const dynamic = "force-dynamic";

function getLlmConfig() {
  return {
    apiKey: process.env.LLM_API_KEY?.trim() || "",
    baseUrl: (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL?.trim() || "gpt-4o-mini",
  };
}

const SYSTEM_PROMPT = `Extract structured medical document data as strict JSON matching this schema:
{
  "documentType": "blood_test" | "prescription" | "doctor_note" | "discharge_summary" | "other",
  "documentDate": "YYYY-MM-DD" (optional),
  "labs": [{ "key": string, "rawName": string, "value": number|string, "unit": string, "referenceRange"?: string, "flag"?: "low"|"normal"|"high"|"critical", "plausible"?: boolean, "confidence": "high"|"medium"|"low", "sourceSnippet": string }],
  "medications": [{ "name": string, "dose"?: string, "frequency"?: string, "duration"?: string, "confidence": "high"|"medium"|"low", "sourceSnippet": string }],
  "diagnoses": [{ "name": string, "mappedCondition"?: "diabetes"|"hypertension"|"high_cholesterol", "confidence": "high"|"medium"|"low", "sourceSnippet": string }],
  "dietaryInstructions": [{ "text": string, "tag": "low_salt"|"avoid_sugar"|"no_fried"|"no_rice"|"avoid_pickles"|"low_potassium"|"high_fiber"|"low_gi", "confidence": "high"|"medium"|"low", "sourceSnippet": string }],
  "allergies": [{ "name": string, "confidence": "high"|"medium"|"low", "sourceSnippet": string }],
  "warnings": string[]
}
Use standard canonical keys where applicable: hba1c (%), fastingSugar (mg/dL), ppSugar (mg/dL), totalCholesterol (mg/dL), ldl (mg/dL), hdl (mg/dL), triglycerides (mg/dL), bp (mmHg string e.g. "148/94"), creatinine (mg/dL), hemoglobin (g/dL), tsh (uIU/mL). Never invent numbers. Include exact sourceSnippet for every extracted item.`;

async function callVisionModel(
  apiKey: string,
  baseUrl: string,
  model: string,
  images: string[],
  retryHint?: string
) {
  const userContent: Array<Record<string, unknown>> = [
    {
      type: "text",
      text: retryHint
        ? `Previous JSON failed schema validation (${retryHint}). Fix and return valid JSON only.`
        : "Extract all lab values, medications, diagnoses, dietary instructions, allergies, and document date from these pages.",
    },
    ...images.slice(0, 4).map((url) => ({
      type: "image_url",
      image_url: { url },
    })),
  ];

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userContent },
      ],
      temperature: 0,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI provider returned status ${res.status}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawContent = json.choices?.[0]?.message?.content || "{}";
  return JSON.parse(rawContent) as unknown;
}

export async function POST(req: NextRequest) {
  const { apiKey, baseUrl, model } = getLlmConfig();
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "key_not_set",
        message: "AI scan: key not set (LLM_API_KEY). Using local scanner.",
      },
      { status: 501 }
    );
  }

  try {
    const body = (await req.json()) as { images?: string[]; lang?: string };
    const images = Array.isArray(body.images) ? body.images.filter((s) => typeof s === "string") : [];
    if (images.length === 0) {
      return NextResponse.json({ error: "missing_images", message: "No images provided" }, { status: 400 });
    }

    const attempt1 = await callVisionModel(apiKey, baseUrl, model, images);
    const parsed1 = ExtractionResultSchema.safeParse(attempt1);
    if (parsed1.success) {
      return NextResponse.json({ extraction: parsed1.data, extractor: "ai-vision" });
    }

    // Retry once with Zod error summary
    const hint = parsed1.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    const attempt2 = await callVisionModel(apiKey, baseUrl, model, images, hint);
    const parsed2 = ExtractionResultSchema.safeParse(attempt2);
    if (parsed2.success) {
      return NextResponse.json({ extraction: parsed2.data, extractor: "ai-vision" });
    }

    return NextResponse.json(
      { error: "schema_validation_failed", message: "AI extraction did not match expected schema" },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "ai_extraction_failed",
        message: err instanceof Error ? err.message : "AI extraction failed",
      },
      { status: 500 }
    );
  }
}
