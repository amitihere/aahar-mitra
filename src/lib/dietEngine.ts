import { t, LangCode } from "@/i18n";
import type { UserProfile } from "./profileStore";
import { classifyIntent, IntentResult } from "./intentService";
import { analyzeFoodQuery } from "./matcher";
import { evaluateFood, compareFoods, RulesResult } from "./rulesEngine";
import { getFoodById, FoodEntry } from "./foodDb";
import type { ConversationContextTurn } from "./providers/types";

export interface DietResponse {
  kind: "verdict" | "confirm" | "language_switch" | "escalation";
  intent: IntentResult;
  foodName: string;
  result?: RulesResult;
  spokenText: string;
  confirmOptions?: [FoodEntry, FoodEntry];
  switchToLang?: LangCode;
  usedUnknownFood?: boolean;
  lastFoodId?: string;
}

/**
 * Deterministic keyless reasoning pipeline:
 * Intent -> Safety / Non-diet -> Follow-up -> Food Matcher -> Rules Engine -> Concise 2-3 sentence reply.
 */
export function runDietPipeline(
  query: string,
  profile: UserProfile | null,
  lang: LangCode,
  context: ConversationContextTurn[] = []
): DietResponse {
  const intent = classifyIntent(query, lang);

  // 1. Voice language switch
  if (intent.intent === "language_switch" && intent.targetLang) {
    const newLang = intent.targetLang;
    const msg = t(newLang, "switchedLanguage");
    return {
      kind: "language_switch",
      intent,
      foodName: "",
      spokenText: msg,
      switchToLang: newLang,
    };
  }

  // 2. Medical safety escalation (chest pain, dizziness, very high/low sugar)
  if (intent.intent === "safety_escalation") {
    const msg = t(lang, "safetyEscalation");
    return {
      kind: "escalation",
      intent,
      foodName: "",
      result: {
        verdict: "avoid",
        reason: msg,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: true,
        unknownFood: false,
        rulesNotice: t(lang, "prototypeRulesNotice"),
      },
      spokenText: msg,
    };
  }

  // 3. Non-diet medical question -> redirect to doctor
  if (intent.intent === "non_diet") {
    const msg = t(lang, "nonDietEscalation");
    return {
      kind: "escalation",
      intent,
      foodName: "",
      result: {
        verdict: "avoid",
        reason: msg,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: true,
        unknownFood: false,
        rulesNotice: t(lang, "prototypeRulesNotice"),
      },
      spokenText: msg,
    };
  }

  // 4. Analyze food mentions
  const analysis = analyzeFoodQuery(query);

  // 5. Follow-up on previous turn ("How much is a small slice?", "What about tomorrow?")
  if (
    (intent.intent === "follow_up" || intent.intent === "portion") &&
    analysis.foods.length === 0 &&
    context.length > 0
  ) {
    const last = context[context.length - 1];
    const lower = query.toLowerCase();
    const isTomorrow = /tomorrow|kal|repu|कल|రేపు/.test(lower);
    const prevFood = getFoodById(
      analyzeFoodQuery(last.foodName).foods[0]?.id || ""
    );
    const prevResult = prevFood ? evaluateFood(prevFood.id, profile, lang) : null;

    if (isTomorrow && prevResult) {
      const alt = prevResult.alternatives[0] || "ragi roti";
      const msg =
        prevResult.verdict === "avoid"
          ? t(lang, "followUpTomorrowAvoid", { food: last.foodName, alt })
          : t(lang, "followUpTomorrow", {
              food: last.foodName,
              portion: prevResult.portion || last.portion,
            });
      return {
        kind: "verdict",
        intent,
        foodName: last.foodName,
        result: { ...prevResult, reason: msg },
        spokenText: msg,
        lastFoodId: prevFood?.id,
      };
    }

    const portionMsg = t(lang, "followUpPortion", {
      food: last.foodName,
      portion: last.portion || prevResult?.portion || "1 small serving",
    });
    return {
      kind: "verdict",
      intent,
      foodName: last.foodName,
      result: prevResult
        ? { ...prevResult, reason: portionMsg }
        : {
            verdict: (last.verdict as "safe" | "limit" | "avoid") || "limit",
            reason: portionMsg,
            portion: last.portion,
            alternatives: [],
            allergyAlert: false,
            safetyEscalation: false,
            unknownFood: false,
            rulesNotice: t(lang, "prototypeRulesNotice"),
          },
      spokenText: portionMsg,
      lastFoodId: prevFood?.id,
    };
  }

  // 6. Special category query: "Which dal is better for me?"
  if (analysis.isDalQuery && analysis.foods.length > 0) {
    const evaluated = analysis.foods.map((f) => ({
      food: f,
      res: evaluateFood(f.id, profile, lang),
    }));
    const rank = { safe: 0, limit: 1, avoid: 2 };
    evaluated.sort((a, b) => rank[a.res.verdict] - rank[b.res.verdict]);
    const best = evaluated[0];
    const bestName = best.food.names[lang] || best.food.names.en;
    const summary = t(lang, "dalComparison", { best: bestName });
    const result: RulesResult = {
      ...best.res,
      reason: `${summary} ${best.res.reason}`.trim(),
    };
    const spokenText = `${summary} ${t(lang, "portion")}: ${best.res.portion}.`;
    return {
      kind: "verdict",
      intent,
      foodName: bestName,
      result,
      spokenText,
      lastFoodId: best.food.id,
    };
  }

  // 7. Special query: "Should I add sugar to my coffee, and how much?"
  if (analysis.isCoffeeSugarQuery) {
    const withSugar = getFoodById("coffee_with_sugar")!;
    const noSugar = getFoodById("coffee_no_sugar")!;
    const sugarRes = evaluateFood(withSugar.id, profile, lang);
    const noSugarRes = evaluateFood(noSugar.id, profile, lang);
    const advice = t(lang, "coffeeSugarAdvice");
    const chosen = sugarRes.allergyAlert ? sugarRes : noSugarRes;
    const coffeeName = withSugar.names[lang] || withSugar.names.en;
    const combinedReason = sugarRes.allergyAlert
      ? sugarRes.reason
      : `${advice} ${sugarRes.reason}`.trim();
    const result: RulesResult = {
      ...sugarRes,
      verdict: sugarRes.allergyAlert
        ? "avoid"
        : sugarRes.verdict === "avoid"
        ? "avoid"
        : "limit",
      portion: noSugar.portion,
      alternatives: chosen.alternatives,
      reason: combinedReason,
    };
    return {
      kind: "verdict",
      intent,
      foodName: coffeeName,
      result,
      spokenText: advice,
      lastFoodId: withSugar.id,
    };
  }

  // 8. Uncertain match -> confirm before answering ("Did you say X or Y?")
  if (analysis.uncertainCandidates) {
    const [f1, f2] = analysis.uncertainCandidates;
    const n1 = f1.names[lang] || f1.names.en;
    const n2 = f2.names[lang] || f2.names.en;
    return {
      kind: "confirm",
      intent,
      foodName: "",
      confirmOptions: [f1, f2],
      spokenText: t(lang, "confirmFood", { food1: n1, food2: n2 }),
    };
  }

  // 9. Unknown food -> never invent nutrition data
  if (analysis.foods.length === 0) {
    const msg = t(lang, "unknownFood");
    return {
      kind: "verdict",
      intent,
      foodName: query.slice(0, 32),
      result: {
        verdict: "limit",
        reason: msg,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: true,
        rulesNotice: t(lang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      usedUnknownFood: true,
    };
  }

  // 10. Comparison ("Rice or chapati today?")
  if (intent.intent === "comparison" && analysis.foods.length >= 2) {
    const cmp = compareFoods(analysis.foods[0], analysis.foods[1], profile, lang);
    const spoken = `${cmp.result.reason} ${t(lang, "portion")}: ${cmp.result.portion}.`;
    return {
      kind: "verdict",
      intent,
      foodName: cmp.title,
      result: cmp.result,
      spokenText: spoken,
      lastFoodId: cmp.chosenFood.id,
    };
  }

  // 11. Single food verdict (2-3 short spoken sentences)
  const food = analysis.foods[0];
  const result = evaluateFood(food.id, profile, lang);
  const foodName = food.names[lang] || food.names.en;
  const verdictLabel = t(lang, result.verdict);

  const sentences: string[] = [];
  if (result.allergyAlert) {
    sentences.push(`${foodName}: ${verdictLabel}. ${result.reason}`);
  } else {
    sentences.push(
      t(lang, "speakAnswer", {
        food: foodName,
        verdict: verdictLabel,
        reason: result.reason,
        portion: result.portion,
      })
    );
  }
  if (result.alternatives.length > 0 && result.verdict !== "safe") {
    sentences.push(
      t(lang, "tryAlternatives", { alts: result.alternatives.slice(0, 2).join(", ") })
    );
  }

  return {
    kind: "verdict",
    intent,
    foodName,
    result,
    spokenText: sentences.join(" "),
    lastFoodId: food.id,
  };
}
