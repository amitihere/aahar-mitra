import { t, LangCode } from "@/i18n";
import type { UserProfile } from "./profileStore";
import { classifyIntent, IntentResult } from "./intentService";
import { analyzeFoodQuery } from "./matcher";
import { evaluateFood, compareFoods, RulesResult } from "./rulesEngine";
import { getFoodById, foods as allFoods, FoodEntry } from "./foodDb";
import type { ConversationContextTurn } from "./providers/types";
import {
  inferMealSlot,
  type MealSlot,
  type LoggedFoodItem,
  type HealthReadingType,
  type ActivityType,
} from "./companionStore";

export interface DietResponse {
  kind:
    | "verdict"
    | "confirm"
    | "language_switch"
    | "escalation"
    | "health_reading"
    | "activity_log"
    | "meal_log";
  intent: IntentResult;
  foodName: string;
  result?: RulesResult;
  spokenText: string;
  confirmOptions?: [FoodEntry, FoodEntry];
  switchToLang?: LangCode;
  usedUnknownFood?: boolean;
  lastFoodId?: string;
  healthReading?: {
    type: HealthReadingType;
    valueText: string;
    numericValue?: number;
    unit: string;
  };
  activityLog?: {
    activityType: ActivityType;
    durationMin: number;
  };
  mealLog?: {
    slot: MealSlot;
    items: LoggedFoodItem[];
    balanceTip: string;
  };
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

  // 3b. Voice Health Reading ("My fasting sugar is 148", "My BP is 130/85")
  if (intent.intent === "health_reading") {
    const bpMatch = query.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    const numMatch = query.match(/(\d{2,3}(?:\.\d+)?)/);
    const low = query.toLowerCase();

    if (bpMatch) {
      const sys = Number(bpMatch[1]);
      const dia = Number(bpMatch[2]);
      const valueText = `${sys}/${dia}`;
      if (sys >= 180 || dia >= 120) {
        const msg = t(lang, "safetyEscalation");
        return {
          kind: "escalation",
          intent,
          foodName: `BP ${valueText}`,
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
      const msg = `Logged blood pressure ${valueText} mmHg. Keep salt low and stay hydrated.`;
      return {
        kind: "health_reading",
        intent,
        foodName: `BP ${valueText} mmHg`,
        healthReading: { type: "bp", valueText, numericValue: sys, unit: "mmHg" },
        result: {
          verdict: sys >= 140 || dia >= 90 ? "limit" : "safe",
          reason: msg,
          portion: "Logged today",
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(lang, "prototypeRulesNotice"),
        },
        spokenText: msg,
      };
    }

    if (numMatch) {
      const val = Number(numMatch[1]);
      const isWeight = /(weight|kg|वजन|బరువు)/.test(low);
      if (isWeight) {
        const msg = `Logged weight ${val} kg. Small steady habits matter most.`;
        return {
          kind: "health_reading",
          intent,
          foodName: `Weight ${val} kg`,
          healthReading: { type: "weight", valueText: String(val), numericValue: val, unit: "kg" },
          result: {
            verdict: "safe",
            reason: msg,
            portion: "Logged today",
            alternatives: [],
            allergyAlert: false,
            safetyEscalation: false,
            unknownFood: false,
            rulesNotice: t(lang, "prototypeRulesNotice"),
          },
          spokenText: msg,
        };
      }

      const isPP = /(pp|post.?meal|after food|after meal)/.test(low);
      const readingType: HealthReadingType = isPP ? "pp_sugar" : "fasting_sugar";
      const label = isPP ? "Post-meal sugar" : "Fasting sugar";

      if (val >= 300 || val < 70) {
        const msg = t(lang, "safetyEscalation");
        return {
          kind: "escalation",
          intent,
          foodName: `${label} ${val} mg/dL`,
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

      const high = isPP ? val > 180 : val > 130;
      const msg = high
        ? `Logged ${label.toLowerCase()} ${val} mg/dL. Keep carbs light today and focus on vegetables and dal.`
        : `Logged ${label.toLowerCase()} ${val} mg/dL. That is in a steady range — keep up your routine.`;
      return {
        kind: "health_reading",
        intent,
        foodName: `${label} ${val} mg/dL`,
        healthReading: {
          type: readingType,
          valueText: String(val),
          numericValue: val,
          unit: "mg/dL",
        },
        result: {
          verdict: high ? "limit" : "safe",
          reason: msg,
          portion: "Logged today",
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(lang, "prototypeRulesNotice"),
        },
        spokenText: msg,
      };
    }
  }

  // 3c. Voice Activity Logging ("I walked for 20 minutes", "I did yoga")
  if (intent.intent === "activity_log") {
    const low = query.toLowerCase();
    let activityType: ActivityType = "walking";
    if (/(yoga|యోగా|योग)/.test(low)) activityType = "yoga";
    else if (/(stretch|stretching)/.test(low)) activityType = "stretching";
    else if (/(exercise|workout|व्यायाम)/.test(low)) activityType = "exercise";

    const durMatch = low.match(/(\d+)\s*(min|mins|minutes|hr|hour|hours|నిమిషాలు|मिनट)/);
    let durationMin = 20;
    if (durMatch) {
      const raw = Number(durMatch[1]);
      durationMin = /(hr|hour)/.test(durMatch[2]) ? raw * 60 : raw;
    }
    const label = activityType.charAt(0).toUpperCase() + activityType.slice(1);
    const msg = `Great job! Logged ${durationMin} minutes of ${activityType}. Gentle daily movement helps blood sugar and heart health.`;
    return {
      kind: "activity_log",
      intent,
      foodName: `${label} · ${durationMin} min`,
      activityLog: { activityType, durationMin },
      result: {
        verdict: "safe",
        reason: msg,
        portion: `${durationMin} min`,
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: false,
        rulesNotice: t(lang, "prototypeRulesNotice"),
      },
      spokenText: msg,
    };
  }

  // 3d. Voice Meal Logging ("I had 3 idlis and sambar for breakfast")
  if (intent.intent === "meal_log") {
    const mealAnalysis = analyzeFoodQuery(query);
    if (mealAnalysis.foods.length === 0) {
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

    const slot = inferMealSlot(query);
    const qtyMatch = query.match(/\b([1-6])\b/);
    const qty = qtyMatch ? Number(qtyMatch[1]) : 1;

    const items: LoggedFoodItem[] = mealAnalysis.foods.map((f, idx) => {
      const mult = idx === 0 && qty > 1 && /piece|roti|idli|dosa|egg/i.test(f.portion) ? Math.min(qty, 4) : 1;
      const grams = Math.round(f.portionGrams * mult);
      const factor = grams / 100;
      const carbsG = Math.round(f.carbsPer100g * factor);
      const proteinPer100 =
        f.category === "dal" || f.category === "protein" ? 8 : f.category === "dairy" ? 4 : f.category === "grain" ? 3 : 1.5;
      const proteinG = Math.round(proteinPer100 * factor);
      const sodiumMg = Math.round(f.sodiumMg * factor);
      const satFatG = Math.round(f.saturatedFatG * factor * 10) / 10;
      const calories = Math.round(carbsG * 4 + proteinG * 4 + satFatG * 9 * 1.6);
      return {
        id: f.id,
        name: f.names[lang] || f.names.en,
        portion: mult > 1 ? `${mult}x ${f.portion}` : f.portion,
        grams,
        carbsG,
        proteinG,
        sodiumMg,
        satFatG,
        calories,
      };
    });

    const totalCarbs = items.reduce((s, it) => s + it.carbsG, 0);
    const totalProtein = items.reduce((s, it) => s + it.proteinG, 0);
    const totalSodium = items.reduce((s, it) => s + it.sodiumMg, 0);

    let balanceTip = "Balanced meal logged! Keep drinking water through the day.";
    if (totalCarbs > 45 && totalProtein < 10) {
      balanceTip = "Carb-heavy meal — next time add a katori of dal, curd, or sprouts for more protein.";
    } else if (totalSodium > 500) {
      balanceTip = "Slightly salty meal — keep your next meal light on salt and avoid pickles.";
    }

    const names = items.map((i) => i.name).join(", ");
    const msg = `Logged ${slot}: ${names} (est. ${totalCarbs}g carbs, ${totalProtein}g protein). ${balanceTip}`;
    return {
      kind: "meal_log",
      intent,
      foodName: `${slot.charAt(0).toUpperCase() + slot.slice(1)}: ${names}`,
      mealLog: { slot, items, balanceTip },
      result: {
        verdict: totalCarbs > 55 || totalSodium > 600 ? "limit" : "safe",
        reason: msg,
        portion: `~${totalCarbs}g carbs · ~${totalProtein}g protein`,
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: false,
        rulesNotice: t(lang, "prototypeRulesNotice"),
      },
      spokenText: msg,
    };
  }

  // 3e. Healthy Snack Finder ("What can I snack on?")
  if (intent.intent === "snack_query") {
    const candidates = allFoods
      .filter((f) => ["snack", "fruit", "drink"].includes(f.category) || f.tags.includes("snack"))
      .map((f) => ({ food: f, res: evaluateFood(f.id, profile, lang) }))
      .filter((x) => !x.res.allergyAlert && x.res.verdict === "safe")
      .slice(0, 3);

    const names = candidates.map((c) => `${c.food.names[lang] || c.food.names.en} (${c.food.portion})`);
    const msg =
      names.length > 0
        ? `Safe snack ideas for your profile: ${names.join(", ")}.`
        : "Try roasted chana, cucumber slices, or unsweetened buttermilk in a small portion.";
    return {
      kind: "verdict",
      intent,
      foodName: "Healthy Snacks",
      result: {
        verdict: "safe",
        reason: msg,
        portion: "1 small serving",
        alternatives: candidates.map((c) => c.food.names[lang] || c.food.names.en),
        allergyAlert: false,
        safetyEscalation: false,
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
