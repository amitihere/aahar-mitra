import type {
  ExtractedProfileDraft,
  ProfileExtractor,
  ReasoningProvider,
  ReasoningRequest,
  ReasoningResponse,
} from "./types";

function getLlmConfig() {
  return {
    apiKey: process.env.LLM_API_KEY?.trim() || "",
    baseUrl: (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL?.trim() || "gpt-4o-mini",
  };
}

/**
 * Optional LLM reasoning provider (active only when LLM_API_KEY is set).
 * Used for unknown-food guidance or nuanced diet explanations.
 */
export class LlmReasoningProvider implements ReasoningProvider {
  readonly name = "llm-openai-compatible";

  isConfigured(): boolean {
    return Boolean(getLlmConfig().apiKey);
  }

  async reason(req: ReasoningRequest): Promise<ReasoningResponse> {
    const { apiKey, baseUrl, model } = getLlmConfig();
    if (!apiKey) {
      throw new Error("key_not_set: LLM_API_KEY is not configured");
    }

    const systemPrompt =
      "You are Aahaar Mitra, a conservative Indian dietary companion for adults managing chronic conditions. " +
      "Reply in JSON: {\"verdict\":\"safe|limit|avoid\",\"foodName\":\"...\",\"portion\":\"...\",\"reason\":\"...\",\"alternatives\":[\"...\"],\"spokenText\":\"...\"}. " +
      "Keep spokenText to 2-3 short, clear sentences in the requested language (" +
      req.lang +
      "). If structured rules-engine numbers/quantities/pairings are provided, you MUST preserve those exact numbers, verdicts, and pairings unchanged. Never diagnose or prescribe. Allergies always force avoid.";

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
          { role: "system", content: systemPrompt },
          {
            role: "user",
            content: JSON.stringify({
              question: req.query,
              language: req.lang,
              profile: req.profile,
              recentContext: req.context.slice(-5),
            }),
          },
        ],
        temperature: 0.2,
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`LLM request failed (${res.status}): ${txt}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(raw) as {
      verdict?: "safe" | "limit" | "avoid";
      foodName?: string;
      portion?: string;
      reason?: string;
      alternatives?: string[];
      spokenText?: string;
    };

    return {
      foodName: parsed.foodName || req.query,
      spokenText: parsed.spokenText || parsed.reason || "",
      provider: this.name,
      result: {
        verdict: parsed.verdict || "limit",
        reason: parsed.reason || "",
        portion: parsed.portion || "",
        alternatives: parsed.alternatives || [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: false,
        rulesNotice: "LLM-assisted guidance — confirm with a dietitian",
      },
    };
  }
}

/**
 * Optional LLM prescription / lab-report extractor (supports image data URLs and text notes).
 */
export class LlmProfileExtractor implements ProfileExtractor {
  readonly name = "llm-profile-extractor";

  isConfigured(): boolean {
    return Boolean(getLlmConfig().apiKey);
  }

  async extract(input: { text?: string; imageBase64?: string }): Promise<ExtractedProfileDraft> {
    const { apiKey, baseUrl, model } = getLlmConfig();
    if (!apiKey) {
      throw new Error("key_not_set: LLM_API_KEY is not configured");
    }

    const userContent: Array<Record<string, unknown>> = [
      {
        type: "text",
        text:
          "Extract patient diet profile JSON with keys: name (string), conditions (array of 'diabetes'|'hypertension'|'high_cholesterol'), " +
          "medications (string[]), labs ({hba1c?:number, fastingSugar?:number, ldl?:number, bp?:string}), allergies (string[]), doctorNotes (string). " +
          (input.text ? `Notes:\n${input.text}` : ""),
      },
    ];

    if (input.imageBase64) {
      userContent.push({
        type: "image_url",
        image_url: { url: input.imageBase64 },
      });
    }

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
          {
            role: "system",
            content: "Extract structured medical profile fields as valid JSON only.",
          },
          { role: "user", content: userContent },
        ],
        temperature: 0,
      }),
    });

    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`LLM extraction failed (${res.status}): ${txt}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const parsed = JSON.parse(json.choices?.[0]?.message?.content || "{}") as Partial<ExtractedProfileDraft>;

    return {
      name: parsed.name,
      conditions: parsed.conditions ?? [],
      medications: parsed.medications ?? [],
      labs: parsed.labs ?? {},
      allergies: parsed.allergies ?? [],
      doctorNotes: parsed.doctorNotes ?? "",
      provider: this.name,
    };
  }
}
