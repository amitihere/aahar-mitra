import { NextRequest, NextResponse } from "next/server";
import type { UserProfile } from "@/lib/profileStore";
import type { ConversationContextTurn } from "@/lib/providers/types";

export const dynamic = "force-dynamic";

interface ChatRequest {
  message?: string;
  lang?: string;
  profile?: UserProfile | null;
  history?: ConversationContextTurn[];
  rulesSummary?: string;
}

function getLlmConfig() {
  return {
    apiKey: process.env.LLM_API_KEY?.trim() || "",
    baseUrl: (process.env.LLM_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL?.trim() || "gpt-4o-mini",
  };
}

function formatProfileContext(profile: UserProfile | null | undefined): string {
  if (!profile) {
    return "No confirmed medical profile on file yet. Give conservative general Indian nutritional guidance and ask if they have diabetes, high BP, cholesterol, or allergies when relevant.";
  }

  const parts: string[] = [];
  if (profile.name) parts.push(`Name: ${profile.name}`);
  if (profile.conditions?.length) {
    parts.push(`Confirmed conditions: ${profile.conditions.join(", ")}`);
  }
  if (profile.medications?.length) {
    parts.push(`Confirmed medications: ${profile.medications.join(", ")}`);
  }
  if (profile.allergies?.length) {
    parts.push(`Allergies (STRICT AVOID): ${profile.allergies.join(", ")}`);
  }
  if (profile.dietaryRestrictions?.length) {
    parts.push(`Dietary restrictions: ${profile.dietaryRestrictions.join(", ")}`);
  }
  if (profile.labs) {
    const labItems: string[] = [];
    if (profile.labs.hba1c !== undefined) labItems.push(`HbA1c: ${profile.labs.hba1c}%`);
    if (profile.labs.fastingSugar !== undefined) {
      labItems.push(`Fasting Sugar: ${profile.labs.fastingSugar} mg/dL`);
    }
    if (profile.labs.ldl !== undefined) labItems.push(`LDL: ${profile.labs.ldl} mg/dL`);
    if (profile.labs.bp) labItems.push(`BP: ${profile.labs.bp}`);
    if (labItems.length) parts.push(`Recent labs: ${labItems.join(", ")}`);
  }
  if (profile.doctorNotes) {
    parts.push(`Doctor notes: ${profile.doctorNotes}`);
  }
  return parts.join("\n");
}

export async function POST(req: NextRequest) {
  const { apiKey, baseUrl, model } = getLlmConfig();
  if (!apiKey) {
    return NextResponse.json({
      keyNotSet: true,
      message: "LLM_API_KEY is not configured. Using deterministic companion responses.",
    });
  }

  try {
    const body = (await req.json()) as ChatRequest;
    const userMessage = (body.message || "").trim();
    if (!userMessage) {
      return NextResponse.json({ error: "missing_message" }, { status: 400 });
    }

    const langHint = body.lang || "en";
    const profileText = formatProfileContext(body.profile);

    const systemPrompt = `You are Aahaar Mitra, a warm, knowledgeable Indian healthcare and nutrition companion for adults managing chronic conditions.

USER MEDICAL PROFILE:
${profileText}

${body.rulesSummary ? `VERIFIED NUTRITION / RULES ENGINE FACTS FOR THIS QUERY (preserve exact numbers and verdicts):\n${body.rulesSummary}\n` : ""}
CONVERSATION STYLE RULES:
- Speak naturally like a caring, knowledgeable Indian healthcare companion — NOT a robotic AI.
- NEVER start with generic openers like "Hello! Thank you for asking", "As an AI assistant", or "Sure, I can help with that!".
- NEVER repeat the user's question back to them.
- Keep answers concise (2 to 4 short, clear sentences) so they sound natural when read aloud by voice synthesis.
- Do NOT use Markdown formatting, asterisks (**), hashtags (##), or bullet lists — write plain, natural conversational sentences.
- Match the user's language and script style naturally (English, Telugu, Telugu-English/Tanglish, Hindi, Tamil, Kannada, Bengali, or Marathi). Language hint: ${langHint}.
- Explain medical or nutritional concepts simply, using familiar Indian foods (roti/chapati, idli, dosa, pappu/dal, annam/rice, sabzi, buttermilk).
- Ask a brief, helpful follow-up or clarifying question when important context (portion size, recent sugar/BP reading, cooking style) is missing.

STRICT MEDICAL & SAFETY RULES:
- Never invent lab values, medications, dosages, or medical facts not present in the user's profile or message.
- Never recommend starting, stopping, or changing prescribed medications or dosages.
- If the user has an allergy, strictly warn against that ingredient and suggest safe alternatives.
- If the user reports urgent symptoms (chest pain, severe shortness of breath, dizziness, fainting, dangerously high/low sugar), advise immediate emergency medical care or calling 108/doctor right away.
- Distinguish general nutritional guidance from personalized medical advice — remind them to confirm medication or major diet changes with their doctor when appropriate.`;

    const recentTurns = (body.history || []).slice(-6).flatMap((turn) => [
      { role: "user" as const, content: turn.question },
      {
        role: "assistant" as const,
        content: `${turn.foodName}: ${turn.verdict}${turn.portion ? ` (${turn.portion})` : ""}`,
      },
    ]);

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          ...recentTurns,
          { role: "user", content: userMessage },
        ],
        temperature: 0.4,
        max_tokens: 260,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json(
        { error: "llm_error", message: `LLM request failed (${res.status}): ${errText}` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = (data.choices?.[0]?.message?.content || "").trim();

    if (!reply) {
      return NextResponse.json({ error: "empty_reply" }, { status: 502 });
    }

    return NextResponse.json({
      keyNotSet: false,
      reply,
      provider: "llm-openai-compatible",
    });
  } catch (err) {
    return NextResponse.json(
      { error: "chat_error", message: err instanceof Error ? err.message : "Chat error" },
      { status: 500 }
    );
  }
}
