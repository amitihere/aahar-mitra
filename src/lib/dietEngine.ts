import { t, LangCode } from "@/i18n";
import type { UserProfile } from "./profileStore";
import {
  classifyIntent,
  inferMealTimeFromClock,
  IntentResult,
} from "./intentService";
import { analyzeFoodQuery } from "./matcher";
import { evaluateFood, compareFoods, getLocalizedPortion, RulesResult } from "./rulesEngine";
import { getFoodById, foods as allFoods, FoodEntry } from "./foodDb";
import {
  planMeals,
  getQuantityGuidance,
  getPairingGuidance,
  QuantityGuidance,
  PairingGuidance,
  MealPlanResult,
} from "./mealPlanner";
import {
  ConversationState,
  createEmptyConversationState,
} from "./conversationState";
import type {
  CompanionData,
  MealSlot,
  LoggedFoodItem,
  HealthReadingType,
  ActivityType,
} from "./companionStore";
import type { DecisionProvenance } from "@/features/health-records/domain/types"; // [health-records]
import {
  attachReportGroundingToResponse,
  handleHealthRecordPipelineIntent,
} from "@/features/health-records/application/pipelineBridge"; // [health-records]

export interface DietResponse {
  kind:
    | "verdict"
    | "meal_plan"
    | "quantity"
    | "pairing"
    | "meal_clarify"
    | "chat"
    | "clarify"
    | "confirm"
    | "language_switch"
    | "escalation"
    | "health_reading"
    | "activity_log"
    | "meal_log";
  intent: IntentResult;
  replyLang: LangCode;
  foodName: string;
  result?: RulesResult;
  mealPlan?: MealPlanResult;
  activeOptionIndex?: number;
  quantityGuidance?: QuantityGuidance;
  pairingGuidance?: PairingGuidance;
  spokenText: string;
  romanizedText?: string;
  clarifySuggestions?: FoodEntry[];
  mealClarifySlots?: MealSlot[];
  confirmOptions?: [FoodEntry, FoodEntry];
  switchToLang?: LangCode;
  usedUnknownFood?: boolean;
  lastFoodId?: string;
  sourceDocId?: string; // [health-records]
  provenance?: DecisionProvenance; // [health-records]
  noConfirmedReport?: boolean; // [health-records]
  navigateToRecords?: boolean; // [health-records]
  updatedState: ConversationState;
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

function mealLabel(meal: MealSlot, lang: LangCode): string {
  if (meal === "breakfast") return t(lang, "slotBreakfast");
  if (meal === "lunch") return t(lang, "slotLunch");
  if (meal === "snack") return t(lang, "slotSnack");
  return t(lang, "slotDinner");
}

function isAmbiguousBoundaryTime(now: Date): boolean {
  const mins = now.getHours() * 60 + now.getMinutes();
  return (mins >= 630 && mins <= 680) || (mins >= 930 && mins <= 980);
}

function buildMealPlanSpoken(
  plan: MealPlanResult,
  optionIdx: number,
  lang: LangCode
): { spoken: string; romanized?: string } {
  const opt = plan.options[optionIdx] || plan.options[0];
  if (!opt) return { spoken: t(lang, "unknownFood") };

  const staple = opt.items.find((i) => i.role === "staple");
  const curry = opt.items.find((i) => i.role === "curry");
  const protein = opt.items.find((i) => i.role === "protein");
  const mLabel = mealLabel(plan.meal, lang);
  const prefix = plan.inferredFromClock
    ? `${t(lang, "showingMealAssumption", { meal: mLabel })} `
    : "";

  if (lang === "te") {
    const main = `${prefix}${mLabel}కు ${staple?.quantityText || ""}, ${curry?.name || ""} మరియు ${protein?.name || ""} తీసుకోండి. ${t(lang, "moreOptionsOnScreen")}`;
    return {
      spoken: main,
      romanized: `${opt.romanizedReason || ""} (${opt.title})`,
    };
  }

  const main = `${prefix}For ${plan.meal}, have ${staple?.quantityText || ""} with ${curry?.quantityText || ""} ${curry?.name || ""} and ${protein?.quantityText || ""} ${protein?.name || ""}. ${t(lang, "moreOptionsOnScreen")}`;
  return { spoken: main };
}

export function runDietPipeline(
  query: string,
  profile: UserProfile | null,
  lang: LangCode,
  context: import("./providers/types").ConversationContextTurn[] = [],
  prevLang: LangCode = lang,
  convState: ConversationState = createEmptyConversationState(lang),
  companionData: CompanionData = { meals: [], readings: [], activities: [] },
  avoidedFoodIds: Set<string> = new Set(),
  now: Date = new Date()
): DietResponse {
  const intent = classifyIntent(query, lang, prevLang);
  const replyLang: LangCode = intent.detectedLang;
  const isTeRom = intent.detectedScript === "te-rom";

  const makeNextState = (patch: Partial<ConversationState>): ConversationState => ({
    ...convState,
    language: replyLang,
    lastIntent: intent.intent,
    ...patch,
    recentTurns: [
      ...convState.recentTurns.slice(-4),
      {
        question: query,
        foodName: patch.lastFoods?.[0] || convState.lastFoods[0] || "",
        verdict: "",
        portion: "",
      },
    ],
  });

  // 1. Voice language switch
  if (intent.intent === "language_switch" && intent.targetLang) {
    const newLang = intent.targetLang;
    const msg = t(newLang, "switchedLanguage");
    return {
      kind: "language_switch",
      intent,
      replyLang: newLang,
      foodName: "",
      spokenText: msg,
      romanizedText: newLang === "te" ? "Teluguku maararu." : undefined,
      switchToLang: newLang,
      updatedState: makeNextState({ language: newLang }),
    };
  }

  // 2. Medical safety escalation
  if (intent.intent === "safety_escalation") {
    const msg = t(replyLang, "safetyEscalation");
    return {
      kind: "escalation",
      intent,
      replyLang,
      foodName: "",
      result: {
        verdict: "avoid",
        reason: msg,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: true,
        unknownFood: false,
        rulesNotice: t(replyLang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      romanizedText:
        replyLang === "te"
          ? "Ee samasyaku dayachesi ventane mee doctor ni sampradinchandi."
          : undefined,
      updatedState: convState,
    };
  }

  // 3. Non-diet medical question -> doctor
  if (intent.intent === "non_diet") {
    const msg = t(replyLang, "nonDietEscalation");
    return {
      kind: "escalation",
      intent,
      replyLang,
      foodName: "",
      result: {
        verdict: "avoid",
        reason: msg,
        portion: "",
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: true,
        unknownFood: false,
        rulesNotice: t(replyLang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      updatedState: convState,
    };
  }

  // 4. Greeting & Thanks
  if (intent.intent === "greeting") {
    const msg = t(replyLang, "greetingReply");
    return {
      kind: "chat",
      intent,
      replyLang,
      foodName: "",
      spokenText: msg,
      romanizedText:
        isTeRom || replyLang === "te"
          ? "Nenu bagunnanu! Eeroju meeru em thinalanukuntunnaru?"
          : undefined,
      updatedState: makeNextState({}),
    };
  }

  if (intent.intent === "thanks") {
    const msg = t(replyLang, "thanksReply");
    return {
      kind: "chat",
      intent,
      replyLang,
      foodName: "",
      spokenText: msg,
      romanizedText:
        isTeRom || replyLang === "te"
          ? "Dhanyavadalu! Mee aahaaram gurinchi eppudaina adagandi."
          : undefined,
      updatedState: makeNextState({}),
    };
  }

  // [health-records] Report summary, lab query, upload navigation, last test date
  const hrResponse = handleHealthRecordPipelineIntent(
    intent,
    query,
    profile,
    replyLang,
    convState,
    makeNextState,
    now
  );
  if (hrResponse) return hrResponse;

  // 5. Follow-up refinements & logging on previous meal options
  if (intent.intent === "followup") {
    const action = intent.followupAction;

    if (action === "log_this" && convState.lastOptions.length > 0) {
      const opt =
        convState.lastOptions[convState.activeOptionIndex] || convState.lastOptions[0];
      const names = opt.items.map((i) => i.name).join(", ");
      const msg =
        replyLang === "te"
          ? `${mealLabel(opt.meal, "te")} నమోదైంది: ${names}.`
          : `Logged ${opt.meal}: ${names}.`;
      return {
        kind: "meal_log",
        intent,
        replyLang,
        foodName: names,
        mealLog: {
          slot: opt.meal,
          items: opt.items.map((i) => i.loggedItem),
          balanceTip: opt.balanceTip,
        },
        result: {
          verdict: "safe",
          reason: msg,
          portion: `~${opt.totalCarbsG}g carbs · ~${opt.totalProteinG}g protein`,
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(replyLang, "prototypeRulesNotice"),
        },
        spokenText: msg,
        updatedState: makeNextState({ lastMeal: opt.meal }),
      };
    }

    if (action === "next_option" && convState.lastOptions.length > 0) {
      const nextIdx = (convState.activeOptionIndex + 1) % convState.lastOptions.length;
      const plan: MealPlanResult = {
        meal: convState.lastMeal || "dinner",
        inferredFromClock: false,
        options: convState.lastOptions,
        profileIncomplete: !profile || profile.conditions.length === 0,
      };
      const { spoken, romanized } = buildMealPlanSpoken(plan, nextIdx, replyLang);
      return {
        kind: "meal_plan",
        intent,
        replyLang,
        foodName: t(replyLang, "mealIdeasTitle", { meal: mealLabel(plan.meal, replyLang) }),
        mealPlan: plan,
        activeOptionIndex: nextIdx,
        spokenText: spoken,
        romanizedText: isTeRom || replyLang === "te" ? romanized : undefined,
        updatedState: makeNextState({ activeOptionIndex: nextIdx }),
      };
    }

    if (
      action === "veg_only" ||
      action === "no_rice" ||
      action === "lighter" ||
      action === "meal_switch"
    ) {
      const targetMeal = intent.mealSlot || convState.lastMeal || inferMealTimeFromClock(now);
      const plan = planMeals(
        targetMeal,
        false,
        profile,
        replyLang,
        companionData,
        avoidedFoodIds,
        {
          vegOnly: action === "veg_only",
          noRice: action === "no_rice",
          lighter: action === "lighter",
        }
      );
      const { spoken, romanized } = buildMealPlanSpoken(plan, 0, replyLang);
      return {
        kind: "meal_plan",
        intent,
        replyLang,
        foodName: t(replyLang, "mealIdeasTitle", { meal: mealLabel(targetMeal, replyLang) }),
        mealPlan: plan,
        activeOptionIndex: 0,
        spokenText: spoken,
        romanizedText: isTeRom || replyLang === "te" ? romanized : undefined,
        updatedState: makeNextState({
          lastMeal: targetMeal,
          lastOptions: plan.options,
          activeOptionIndex: 0,
          lastFoods: plan.options[0]?.items.map((i) => i.foodId) ?? [],
        }),
      };
    }
  }

  // 6. Meal Suggestion ("what to eat for dinner", "dinner ki em tinali", "what to eat")
  if (intent.intent === "meal_suggestion") {
    const explicitMeal = intent.mealSlot;
    if (!explicitMeal && !convState.lastMeal && isAmbiguousBoundaryTime(now)) {
      const msg = t(replyLang, "whichMealQuestion");
      return {
        kind: "meal_clarify",
        intent,
        replyLang,
        foodName: "",
        spokenText: msg,
        romanizedText:
          isTeRom || replyLang === "te"
            ? "Idi ye poota bhojanam kosam? (Breakfast / Lunch / Snack / Dinner)"
            : undefined,
        mealClarifySlots: ["breakfast", "lunch", "snack", "dinner"],
        updatedState: makeNextState({ pendingQuestion: "meal_slot" }),
      };
    }

    const meal = explicitMeal || convState.lastMeal || inferMealTimeFromClock(now);
    const inferredFromClock = !explicitMeal;
    const plan = planMeals(
      meal,
      inferredFromClock,
      profile,
      replyLang,
      companionData,
      avoidedFoodIds
    );
    const { spoken, romanized } = buildMealPlanSpoken(plan, 0, replyLang);

    return attachReportGroundingToResponse(
      {
        kind: "meal_plan",
        intent,
        replyLang,
        foodName: t(replyLang, "mealIdeasTitle", { meal: mealLabel(meal, replyLang) }),
        mealPlan: plan,
        activeOptionIndex: 0,
        spokenText: spoken,
        romanizedText: isTeRom || replyLang === "te" ? romanized : undefined,
        updatedState: makeNextState({
          lastMeal: meal,
          lastOptions: plan.options,
          activeOptionIndex: 0,
          lastFoods: plan.options[0]?.items.map((i) => i.foodId) ?? [],
          pendingQuestion: null,
        }),
      },
      profile,
      convState
    );
  }

  // 7. Quantity Intent ("how many chapatis for dinner", "how many?", "entha?")
  if (intent.intent === "quantity") {
    const analysis = analyzeFoodQuery(query);
    const foodId = analysis.foods[0]?.id || convState.lastFoods[0];
    if (!foodId) {
      const suggestions = ["chapati", "ragi_roti", "rice_white"]
        .map((id) => getFoodById(id))
        .filter((f): f is FoodEntry => Boolean(f));
      return {
        kind: "clarify",
        intent,
        replyLang,
        foodName: "",
        spokenText: t(replyLang, "whichFoodQuantity"),
        clarifySuggestions: suggestions,
        updatedState: makeNextState({ pendingQuestion: "quantity_food" }),
      };
    }

    const meal = intent.mealSlot || convState.lastMeal || inferMealTimeFromClock(now);
    const qg = getQuantityGuidance(foodId, meal, profile, replyLang);
    if (qg) {
      const spoken = `${qg.reason} ${qg.hardStopNote}`;
      return {
        kind: "quantity",
        intent,
        replyLang,
        foodName: qg.foodName,
        quantityGuidance: qg,
        spokenText: spoken,
        romanizedText: isTeRom || replyLang === "te" ? qg.romanizedText : undefined,
        lastFoodId: foodId,
        updatedState: makeNextState({ lastFoods: [foodId], lastMeal: meal }),
      };
    }
  }

  // 8. Pairing Intent ("with which curry?", "chapati ki em curry")
  if (intent.intent === "pairing") {
    const analysis = analyzeFoodQuery(query);
    const foodId = analysis.foods[0]?.id || convState.lastFoods[0];
    if (!foodId) {
      const suggestions = ["chapati", "jowar_roti", "ragi_roti"]
        .map((id) => getFoodById(id))
        .filter((f): f is FoodEntry => Boolean(f));
      return {
        kind: "clarify",
        intent,
        replyLang,
        foodName: "",
        spokenText: t(replyLang, "whichFoodPairing"),
        clarifySuggestions: suggestions,
        updatedState: makeNextState({ pendingQuestion: "pairing_food" }),
      };
    }

    const pg = getPairingGuidance(foodId, profile, replyLang, companionData);
    if (pg) {
      return {
        kind: "pairing",
        intent,
        replyLang,
        foodName: pg.foodName,
        pairingGuidance: pg,
        spokenText: `${pg.reason} ${pg.cookingMethod}`,
        romanizedText: isTeRom || replyLang === "te" ? pg.romanizedText : undefined,
        lastFoodId: foodId,
        updatedState: makeNextState({ lastFoods: [foodId] }),
      };
    }
  }

  // 9. Health Reading, Activity Log, Meal Log, Snack Query
  if (intent.intent === "health_reading") {
    const bpMatch = query.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    const numMatch = query.match(/(\d{2,3}(?:\.\d+)?)/);
    const low = query.toLowerCase();

    if (bpMatch) {
      const sys = Number(bpMatch[1]);
      const dia = Number(bpMatch[2]);
      const valueText = `${sys}/${dia}`;
      if (sys >= 180 || dia >= 120) {
        const msg = t(replyLang, "safetyEscalation");
        return {
          kind: "escalation",
          intent,
          replyLang,
          foodName: `BP ${valueText}`,
          result: {
            verdict: "avoid",
            reason: msg,
            portion: "",
            alternatives: [],
            allergyAlert: false,
            safetyEscalation: true,
            unknownFood: false,
            rulesNotice: t(replyLang, "prototypeRulesNotice"),
          },
          spokenText: msg,
          updatedState: convState,
        };
      }
      const msg =
        replyLang === "te"
          ? `బీపీ ${valueText} mmHg నమోదైంది. ఉప్పు తక్కువగా తీసుకోండి.`
          : `Logged blood pressure ${valueText} mmHg. Keep salt low and stay hydrated.`;
      return {
        kind: "health_reading",
        intent,
        replyLang,
        foodName: `BP ${valueText} mmHg`,
        healthReading: { type: "bp", valueText, numericValue: sys, unit: "mmHg" },
        result: {
          verdict: sys >= 140 || dia >= 90 ? "limit" : "safe",
          reason: msg,
          portion: replyLang === "te" ? "ఈరోజు నమోదు" : "Logged today",
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(replyLang, "prototypeRulesNotice"),
        },
        spokenText: msg,
        updatedState: makeNextState({}),
      };
    }

    if (numMatch) {
      const val = Number(numMatch[1]);
      const isWeight = /(weight|kg|బరువు)/.test(low);
      if (isWeight) {
        const msg =
          replyLang === "te"
            ? `బరువు ${val} kg నమోదైంది.`
            : `Logged weight ${val} kg.`;
        return {
          kind: "health_reading",
          intent,
          replyLang,
          foodName: replyLang === "te" ? `బరువు ${val} kg` : `Weight ${val} kg`,
          healthReading: { type: "weight", valueText: String(val), numericValue: val, unit: "kg" },
          result: {
            verdict: "safe",
            reason: msg,
            portion: replyLang === "te" ? "ఈరోజు నమోదు" : "Logged today",
            alternatives: [],
            allergyAlert: false,
            safetyEscalation: false,
            unknownFood: false,
            rulesNotice: t(replyLang, "prototypeRulesNotice"),
          },
          spokenText: msg,
          updatedState: makeNextState({}),
        };
      }

      const isPP = /(pp|post.?meal|after food|after meal)/.test(low);
      const readingType: HealthReadingType = isPP ? "pp_sugar" : "fasting_sugar";
      const label =
        replyLang === "te"
          ? isPP
            ? "భోజనం తర్వాత షుగర్"
            : "ఉదయం షుగర్"
          : isPP
          ? "Post-meal sugar"
          : "Fasting sugar";

      if (val >= 300 || val < 70) {
        const msg = t(replyLang, "safetyEscalation");
        return {
          kind: "escalation",
          intent,
          replyLang,
          foodName: `${label} ${val} mg/dL`,
          result: {
            verdict: "avoid",
            reason: msg,
            portion: "",
            alternatives: [],
            allergyAlert: false,
            safetyEscalation: true,
            unknownFood: false,
            rulesNotice: t(replyLang, "prototypeRulesNotice"),
          },
          spokenText: msg,
          updatedState: convState,
        };
      }

      const high = isPP ? val > 180 : val > 130;
      const msg =
        replyLang === "te"
          ? high
            ? `${label} ${val} mg/dL నమోదైంది. ఈరోజు పిండిపదార్థాలు తగ్గించి కూరగాయలు తీసుకోండి.`
            : `${label} ${val} mg/dL నమోదైంది. ఇది మంచి స్థాయిలో ఉంది.`
          : high
          ? `Logged ${label.toLowerCase()} ${val} mg/dL. Keep carbs light today.`
          : `Logged ${label.toLowerCase()} ${val} mg/dL. Steady range — keep it up.`;
      return {
        kind: "health_reading",
        intent,
        replyLang,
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
          portion: replyLang === "te" ? "ఈరోజు నమోదు" : "Logged today",
          alternatives: [],
          allergyAlert: false,
          safetyEscalation: false,
          unknownFood: false,
          rulesNotice: t(replyLang, "prototypeRulesNotice"),
        },
        spokenText: msg,
        updatedState: makeNextState({}),
      };
    }
  }

  if (intent.intent === "activity_log") {
    const low = query.toLowerCase();
    let activityType: ActivityType = "walking";
    if (/(yoga|యోగా)/.test(low)) activityType = "yoga";
    else if (/(stretch|stretching)/.test(low)) activityType = "stretching";
    else if (/(exercise|workout|వ్యాయామం)/.test(low)) activityType = "exercise";

    const durMatch = low.match(/(\d+)\s*(min|mins|minutes|hr|hour|hours|నిమిషాలు)/);
    let durationMin = 20;
    if (durMatch) {
      const raw = Number(durMatch[1]);
      durationMin = /(hr|hour)/.test(durMatch[2]) ? raw * 60 : raw;
    }
    const label = activityType.charAt(0).toUpperCase() + activityType.slice(1);
    const msg =
      replyLang === "te"
        ? `చాలా బాగుంది! ${durationMin} నిమిషాల వ్యాయామం నమోదైంది.`
        : `Great job! Logged ${durationMin} minutes of ${activityType}.`;
    return {
      kind: "activity_log",
      intent,
      replyLang,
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
        rulesNotice: t(replyLang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      updatedState: makeNextState({}),
    };
  }

  if (intent.intent === "meal_log") {
    const mealAnalysis = analyzeFoodQuery(query);
    if (mealAnalysis.foods.length === 0) {
      const suggestions = ["mango", "idli", "coconut_water"]
        .map((id) => getFoodById(id))
        .filter((f): f is FoodEntry => Boolean(f));
      return {
        kind: "clarify",
        intent,
        replyLang,
        foodName: "",
        spokenText: t(replyLang, "unknownFood"),
        clarifySuggestions: suggestions,
        usedUnknownFood: true,
        updatedState: makeNextState({}),
      };
    }

    const slot = intent.mealSlot || inferMealTimeFromClock(now);
    const qtyMatch = query.match(/\b([1-6])\b/);
    const qty = qtyMatch ? Number(qtyMatch[1]) : 1;

    const items: LoggedFoodItem[] = mealAnalysis.foods.map((f, idx) => {
      const mult =
        idx === 0 && qty > 1 && /piece|roti|idli|dosa|egg/i.test(f.portion)
          ? Math.min(qty, 4)
          : 1;
      const grams = Math.round(f.portionGrams * mult);
      const factor = grams / 100;
      const carbsG = Math.round(f.carbsPer100g * factor);
      const proteinPer100 =
        f.category === "dal" || f.category === "protein" ? 8 : f.category === "dairy" ? 4 : 3;
      const proteinG = Math.round(proteinPer100 * factor);
      const sodiumMg = Math.round(f.sodiumMg * factor);
      const satFatG = Math.round(f.saturatedFatG * factor * 10) / 10;
      const calories = Math.round(carbsG * 4 + proteinG * 4 + satFatG * 9 * 1.6);
      const locPortion = getLocalizedPortion(f, replyLang);
      return {
        id: f.id,
        name: f.names[replyLang] || f.names.en,
        portion: mult > 1 ? `${mult}x ${locPortion}` : locPortion,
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

    let balanceTip =
      replyLang === "te"
        ? "సమతుల్య భోజనం నమోదైంది!"
        : "Balanced meal logged!";
    if (totalCarbs > 45 && totalProtein < 10) {
      balanceTip =
        replyLang === "te"
          ? "పిండిపదార్థాలు ఎక్కువగా ఉన్నాయి — వచ్చేసారి పప్పు లేదా పెరుగు జతచేయండి."
          : "Carb-heavy meal — next time add a katori of dal or curd for protein.";
    } else if (totalSodium > 500) {
      balanceTip =
        replyLang === "te"
          ? "ఉప్పు కొంచెం ఎక్కువగా ఉంది — తర్వాత భోజనంలో ఉప్పు తగ్గించండి."
          : "Slightly salty meal — keep your next meal light on salt.";
    }

    const names = items.map((i) => i.name).join(", ");
    const msg =
      replyLang === "te"
        ? `${names} నమోదైంది (${totalCarbs} గ్రా కార్బ్స్). ${balanceTip}`
        : `Logged ${slot}: ${names} (est. ${totalCarbs}g carbs, ${totalProtein}g protein). ${balanceTip}`;
    return {
      kind: "meal_log",
      intent,
      replyLang,
      foodName: names,
      mealLog: { slot, items, balanceTip },
      result: {
        verdict: totalCarbs > 55 || totalSodium > 600 ? "limit" : "safe",
        reason: msg,
        portion:
          replyLang === "te"
            ? `~${totalCarbs} గ్రా కార్బ్స్ · ~${totalProtein} గ్రా ప్రోటీన్`
            : `~${totalCarbs}g carbs · ~${totalProtein}g protein`,
        alternatives: [],
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: false,
        rulesNotice: t(replyLang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      updatedState: makeNextState({
        lastFoods: items.map((i) => i.id),
        lastMeal: slot,
      }),
    };
  }

  if (intent.intent === "snack_query") {
    const candidates = allFoods
      .filter((f) => ["snack", "fruit", "drink"].includes(f.category) || f.tags.includes("snack"))
      .map((f) => ({ food: f, res: evaluateFood(f.id, profile, replyLang) }))
      .filter((x) => !x.res.allergyAlert && x.res.verdict === "safe")
      .slice(0, 3);

    const names = candidates.map(
      (c) => `${c.food.names[replyLang] || c.food.names.en} (${getLocalizedPortion(c.food, replyLang)})`
    );
    const msg =
      replyLang === "te"
        ? `మీ ఆరోగ్యానికి సురక్షితమైన చిరుతిండి: ${names.join(", ")}.`
        : `Safe snack ideas for your profile: ${names.join(", ")}.`;
    return {
      kind: "verdict",
      intent,
      replyLang,
      foodName: replyLang === "te" ? "ఆరోగ్యకరమైన చిరుతిండి" : "Healthy Snacks",
      result: {
        verdict: "safe",
        reason: msg,
        portion: replyLang === "te" ? "1 చిన్న పరిమాణం" : "1 small serving",
        alternatives: candidates.map((c) => c.food.names[replyLang] || c.food.names.en),
        allergyAlert: false,
        safetyEscalation: false,
        unknownFood: false,
        rulesNotice: t(replyLang, "prototypeRulesNotice"),
      },
      spokenText: msg,
      updatedState: makeNextState({ lastFoods: candidates.map((c) => c.food.id) }),
    };
  }

  // 10. Food matching & single-food / comparison verdicts
  const analysis = analyzeFoodQuery(query);

  // Follow-up tomorrow
  if (
    (intent.intent === "follow_up" || intent.intent === "portion") &&
    analysis.foods.length === 0 &&
    (convState.lastFoods.length > 0 || context.length > 0)
  ) {
    const prevId = convState.lastFoods[0] || "";
    const prevFood = getFoodById(prevId);
    const prevName = prevFood ? prevFood.names[replyLang] || prevFood.names.en : context[context.length - 1]?.foodName || "";
    const prevResult = prevFood ? evaluateFood(prevFood.id, profile, replyLang) : null;
    if (prevResult) {
      const alt = prevResult.alternatives[0] || (replyLang === "te" ? "రాగి రొట్టె" : "ragi roti");
      const msg =
        prevResult.verdict === "avoid"
          ? t(replyLang, "followUpTomorrowAvoid", { food: prevName, alt })
          : t(replyLang, "followUpTomorrow", { food: prevName, portion: prevResult.portion });
      return {
        kind: "verdict",
        intent,
        replyLang,
        foodName: prevName,
        result: { ...prevResult, reason: msg },
        spokenText: msg,
        lastFoodId: prevFood?.id,
        updatedState: makeNextState({ lastFoods: prevFood ? [prevFood.id] : [] }),
      };
    }
  }

  // Dal comparison
  if (analysis.isDalQuery && analysis.foods.length > 0) {
    const evaluated = analysis.foods.map((f) => ({
      food: f,
      res: evaluateFood(f.id, profile, replyLang),
    }));
    const rank = { safe: 0, limit: 1, avoid: 2 };
    evaluated.sort((a, b) => rank[a.res.verdict] - rank[b.res.verdict]);
    const best = evaluated[0];
    const bestName = best.food.names[replyLang] || best.food.names.en;
    const summary = t(replyLang, "dalComparison", { best: bestName });
    const result: RulesResult = {
      ...best.res,
      reason: `${summary} ${best.res.reason}`.trim(),
    };
    return {
      kind: "verdict",
      intent,
      replyLang,
      foodName: bestName,
      result,
      spokenText: `${summary} ${t(replyLang, "portion")}: ${best.res.portion}.`,
      lastFoodId: best.food.id,
      updatedState: makeNextState({ lastFoods: [best.food.id] }),
    };
  }

  // Coffee + sugar
  if (analysis.isCoffeeSugarQuery) {
    const withSugar = getFoodById("coffee_with_sugar")!;
    const noSugar = getFoodById("coffee_no_sugar")!;
    const sugarRes = evaluateFood(withSugar.id, profile, replyLang);
    const noSugarRes = evaluateFood(noSugar.id, profile, replyLang);
    const advice = t(replyLang, "coffeeSugarAdvice");
    const chosen = sugarRes.allergyAlert ? sugarRes : noSugarRes;
    const coffeeName = withSugar.names[replyLang] || withSugar.names.en;
    const result: RulesResult = {
      ...sugarRes,
      verdict: sugarRes.allergyAlert ? "avoid" : sugarRes.verdict === "avoid" ? "avoid" : "limit",
      portion: getLocalizedPortion(noSugar, replyLang),
      alternatives: chosen.alternatives,
      reason: sugarRes.allergyAlert ? sugarRes.reason : `${advice} ${sugarRes.reason}`.trim(),
    };
    return {
      kind: "verdict",
      intent,
      replyLang,
      foodName: coffeeName,
      result,
      spokenText: advice,
      lastFoodId: withSugar.id,
      updatedState: makeNextState({ lastFoods: [withSugar.id] }),
    };
  }

  // Uncertain match -> 2-button confirmation
  if (analysis.uncertainCandidates) {
    const [f1, f2] = analysis.uncertainCandidates;
    const n1 = f1.names[replyLang] || f1.names.en;
    const n2 = f2.names[replyLang] || f2.names.en;
    return {
      kind: "confirm",
      intent,
      replyLang,
      foodName: "",
      confirmOptions: [f1, f2],
      spokenText: t(replyLang, "confirmFood", { food1: n1, food2: n2 }),
      updatedState: makeNextState({}),
    };
  }

  // Single-food question with no food matched -> clarify bubble
  if (analysis.foods.length === 0) {
    const suggestions = ["mango", "idli", "coconut_water"]
      .map((id) => getFoodById(id))
      .filter((f): f is FoodEntry => Boolean(f));
    return {
      kind: "clarify",
      intent,
      replyLang,
      foodName: "",
      spokenText: t(replyLang, "unknownFood"),
      romanizedText:
        isTeRom || replyLang === "te"
          ? "Meeru ye aahaaram gurinchi adugutunnaru? Kindha okati nokkandi."
          : undefined,
      clarifySuggestions: suggestions,
      usedUnknownFood: true,
      updatedState: makeNextState({}),
    };
  }

  // Comparison
  if (intent.intent === "comparison" && analysis.foods.length >= 2) {
    const cmp = compareFoods(analysis.foods[0], analysis.foods[1], profile, replyLang);
    return {
      kind: "verdict",
      intent,
      replyLang,
      foodName: cmp.title,
      result: cmp.result,
      spokenText: `${cmp.result.reason} ${t(replyLang, "portion")}: ${cmp.result.portion}.`,
      lastFoodId: cmp.chosenFood.id,
      updatedState: makeNextState({ lastFoods: [cmp.chosenFood.id] }),
    };
  }

  // Single food verdict (include exact staple quantity + pairing note when staple!)
  const food = analysis.foods[0];
  const result = evaluateFood(food.id, profile, replyLang);
  const userSpokenTerm = analysis.matchedTerms[food.id];
  const foodName =
    isTeRom && userSpokenTerm && /^[a-z\s-]+$/i.test(userSpokenTerm)
      ? userSpokenTerm
      : food.names[replyLang] || food.names.en;

  let enrichedReason = result.reason;
  let enrichedPortion = result.portion;
  if (food.role === "staple") {
    const meal = intent.mealSlot || convState.lastMeal || inferMealTimeFromClock(now);
    const qg = getQuantityGuidance(food.id, meal, profile, replyLang);
    if (qg) {
      enrichedPortion = qg.headline;
      enrichedReason = `${qg.reason} ${result.reason}`.trim();
    }
  }

  const finalResult: RulesResult = {
    ...result,
    portion: enrichedPortion,
    reason: enrichedReason,
  };

  const spokenText = t(replyLang, "speakAnswer", {
    food: foodName,
    verdict: t(replyLang, finalResult.verdict),
    reason: finalResult.reason,
    portion: finalResult.portion,
  });

  return attachReportGroundingToResponse(
    {
      kind: "verdict",
      intent,
      replyLang,
      foodName,
      result: finalResult,
      spokenText,
      romanizedText:
        isTeRom || replyLang === "te"
          ? `${food.names["te-rom"] || food.names.en}: ${finalResult.verdict}. ${food.portions?.["te-rom"] || finalResult.portion}.`
          : undefined,
      lastFoodId: food.id,
      updatedState: makeNextState({
        lastFoods: [food.id],
        lastMeal: intent.mealSlot || convState.lastMeal,
      }),
    },
    profile,
    convState
  );
}
