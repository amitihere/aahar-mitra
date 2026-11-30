import rulesJson from "@/data/rules.json";
import { foods, FoodEntry, getFoodById } from "./foodDb";
import { evaluateFood, findMatchingAllergens, getLocalizedPortion } from "./rulesEngine";
import type { UserProfile } from "./profileStore";
import type { CompanionData, MealSlot, LoggedFoodItem } from "./companionStore";
import type { MealOption, MealPlateItem } from "./conversationState";
import type { LangCode } from "@/i18n";

export type ProfileTier = "strict" | "moderate" | "relaxed";

export interface QuantityGuidance {
  foodId: string;
  foodName: string;
  number: number;
  unit: string;
  headline: string;
  hardStopNote: string;
  withItems: string[];
  limitItems: string[];
  reason: string;
  romanizedText?: string;
  rulesNotice: string;
}

export interface PairingGuidance {
  foodId: string;
  foodName: string;
  bestPairings: string[];
  limitPairings: string[];
  cookingMethod: string;
  reason: string;
  romanizedText?: string;
  rulesNotice: string;
}

export interface MealPlanResult {
  meal: MealSlot;
  inferredFromClock: boolean;
  options: MealOption[];
  profileIncomplete: boolean;
}

export function getProfileTier(profile: UserProfile | null): ProfileTier {
  if (!profile || profile.conditions.length === 0) return "strict";
  const hba1c = profile.labs?.hba1c;
  const fasting = profile.labs?.fastingSugar;
  const ldl = profile.labs?.ldl;
  const bpParts = profile.labs?.bp?.split("/").map(Number);
  const sys = bpParts?.[0];

  if (
    (typeof hba1c === "number" && hba1c >= 8.0) ||
    (typeof fasting === "number" && fasting >= 140) ||
    (typeof sys === "number" && sys >= 145) ||
    (typeof ldl === "number" && ldl >= 160)
  ) {
    return "strict";
  }

  if (
    (typeof hba1c === "number" && hba1c >= 6.8) ||
    profile.conditions.length >= 2
  ) {
    return "moderate";
  }

  return "relaxed";
}

function isFoodAllowed(
  food: FoodEntry,
  profile: UserProfile | null,
  avoidedFoodIds: Set<string>
): boolean {
  if (avoidedFoodIds.has(food.id)) return false;

  if (profile) {
    // Allergies ALWAYS override
    if (findMatchingAllergens(food.allergens, profile.allergies ?? []).length > 0) {
      return false;
    }

    // Doctor notes hard exclusions (e.g. "no rice", "avoid pickles", "potassium")
    const notes = (profile.doctorNotes || "").toLowerCase();
    if (notes.includes("no rice") && food.id === "rice_white") return false;
    if (notes.includes("potassium") && food.tags.includes("potassium-rich")) return false;

    // Medication interactions from rules.json
    const medsText = (profile.medications || []).join(" ").toLowerCase();
    for (const mi of rulesJson.medicationInteractions || []) {
      const hasMed = mi.medKeywords.some((k) => medsText.includes(k));
      if (hasMed && notes.includes("potassium") && food.tags.includes(mi.avoidTag)) {
        return false;
      }
    }

    const res = evaluateFood(food.id, profile, "en");
    if (res.verdict === "avoid") return false;
  } else {
    if (food.glycemicCategory === "high" || food.sodiumMg > 400) return false;
  }

  return true;
}

function computeFoodScore(
  food: FoodEntry,
  profile: UserProfile | null,
  favorites: Map<string, number>,
  lighterMode: boolean
): number {
  let score = 0;
  if (food.glycemicCategory === "low") score += 3;
  else if (food.glycemicCategory === "medium") score += 1;

  if (food.tags.includes("high-fiber")) score += 2;
  if (food.tags.includes("fried") || food.tags.includes("creamy")) score -= 5;

  if (profile?.conditions.includes("hypertension")) {
    score += food.sodiumMg <= 150 ? 2 : -1;
  }
  if (profile?.conditions.includes("high_cholesterol")) {
    score += food.saturatedFatG <= 1.0 ? 2 : -2;
  }

  if (lighterMode) {
    score -= food.carbsPer100g / 15;
  }

  const favCount = favorites.get(food.id) || 0;
  score += Math.min(3, favCount);
  return score;
}

function getTodayUsage(companionData: CompanionData, todayKey: string) {
  const todayMeals = companionData.meals.filter((m) => m.dateKey === todayKey);
  const items = todayMeals.flatMap((m) => m.items);
  return {
    todayMeals,
    carbsG: items.reduce((s, i) => s + i.carbsG, 0),
    sodiumMg: items.reduce((s, i) => s + i.sodiumMg, 0),
    satFatG: items.reduce((s, i) => s + i.satFatG, 0),
    lastStapleId:
      todayMeals.length > 0
        ? todayMeals[todayMeals.length - 1].items[0]?.id
        : undefined,
  };
}

function makePlateItem(
  food: FoodEntry,
  role: MealPlateItem["role"],
  lang: LangCode,
  quantityOverride?: string,
  gramsOverride?: number
): MealPlateItem {
  const grams = gramsOverride ?? food.portionGrams;
  const factor = grams / 100;
  const carbsG = Math.round(food.carbsPer100g * factor);
  const proteinPer100 =
    food.role === "protein" ? 9 : food.role === "side" && food.category === "dairy" ? 4 : 3;
  const proteinG = Math.round(proteinPer100 * factor);
  const sodiumMg = Math.round(food.sodiumMg * factor);
  const satFatG = Math.round(food.saturatedFatG * factor * 10) / 10;
  const calories = Math.round(carbsG * 4 + proteinG * 4 + satFatG * 9 * 1.5);
  const qtyText = quantityOverride || getLocalizedPortion(food, lang);

  return {
    foodId: food.id,
    name: food.names[lang] || food.names.en,
    quantityText: qtyText,
    role,
    loggedItem: {
      id: food.id,
      name: food.names[lang] || food.names.en,
      portion: qtyText,
      grams,
      carbsG,
      proteinG,
      sodiumMg,
      satFatG,
      calories,
    },
  };
}

export function planMeals(
  meal: MealSlot,
  inferredFromClock: boolean,
  profile: UserProfile | null,
  lang: LangCode,
  companionData: CompanionData,
  avoidedFoodIds: Set<string>,
  options: { vegOnly?: boolean; noRice?: boolean; lighter?: boolean } = {}
): MealPlanResult {
  const todayKey = new Date().toISOString().slice(0, 10);
  const usage = getTodayUsage(companionData, todayKey);
  const tier = getProfileTier(profile);
  const heavyCarbsToday = usage.carbsG >= 60 || options.lighter;

  // Count favorites across logged meals
  const favorites = new Map<string, number>();
  for (const m of companionData.meals) {
    for (const it of m.items) {
      favorites.set(it.id, (favorites.get(it.id) || 0) + 1);
    }
  }

  const filterPool = (role: FoodEntry["role"]) =>
    foods
      .filter((f) => {
        if ((f.role || "side") !== role) return false;
        if (f.mealTypes && !f.mealTypes.includes(meal) && role === "staple") return false;
        if (options.vegOnly && f.tags.includes("non-veg")) return false;
        if (options.noRice && (f.id === "rice_white" || f.id === "rice_brown")) return false;
        return isFoodAllowed(f, profile, avoidedFoodIds);
      })
      .sort((a, b) => {
        // Avoid repeating last meal's staple at the top
        const aRepeat = a.id === usage.lastStapleId ? -4 : 0;
        const bRepeat = b.id === usage.lastStapleId ? -4 : 0;
        return (
          computeFoodScore(b, profile, favorites, Boolean(heavyCarbsToday)) +
          bRepeat -
          (computeFoodScore(a, profile, favorites, Boolean(heavyCarbsToday)) + aRepeat)
        );
      });

  let staples = filterPool("staple");
  if (staples.length < 3) {
    staples = foods.filter(
      (f) => f.role === "staple" && isFoodAllowed(f, profile, avoidedFoodIds)
    );
  }
  const proteins = filterPool("protein");
  const curries = filterPool("curry");
  const sides = filterPool("side");

  const quantitiesMap = rulesJson.quantities as Record<
    string,
    {
      unitEn: string;
      unitTe: string;
      breakfast?: Record<ProfileTier, number>;
      lunch?: Record<ProfileTier, number>;
      dinner?: Record<ProfileTier, number>;
      snack?: Record<ProfileTier, number>;
    }
  >;

  const mealOptions: MealOption[] = [];
  for (let i = 0; i < Math.min(3, staples.length); i++) {
    const staple = staples[i];
    const protein = proteins[i % Math.max(1, proteins.length)] || getFoodById("moong_dal")!;
    const curry = curries[i % Math.max(1, curries.length)] || getFoodById("bhindi")!;
    const side = sides[i % Math.max(1, sides.length)] || getFoodById("cucumber_salad")!;

    // Compute exact quantity for staple using rules.json
    const qRule = quantitiesMap[staple.id];
    let stapleQtyText = getLocalizedPortion(staple, lang);
    let stapleGrams = staple.portionGrams;
    if (qRule) {
      const mealCounts = (qRule as unknown as Record<string, { strict: number; moderate: number; relaxed: number } | undefined>)[meal] || qRule.dinner || qRule.lunch;
      let count = mealCounts ? mealCounts[tier] : 1;
      if (heavyCarbsToday && count > 1) {
        count = Math.max(1, count - 1);
      } else if (heavyCarbsToday && count > 0.5 && count <= 1) {
        count = 0.5;
      }
      const unitLabel = lang === "te" ? qRule.unitTe : qRule.unitEn;
      stapleQtyText = `${count} ${unitLabel}`;
      stapleGrams = Math.round(staple.portionGrams * Math.min(1.5, Math.max(0.5, count / 2)));
    }

    const plateItems: MealPlateItem[] = [
      makePlateItem(staple, "staple", lang, stapleQtyText, stapleGrams),
      makePlateItem(protein, "protein", lang),
      makePlateItem(curry, "curry", lang),
      makePlateItem(side, "side", lang),
    ];

    const totalCarbsG = plateItems.reduce((s, it) => s + it.loggedItem.carbsG, 0);
    const totalProteinG = plateItems.reduce((s, it) => s + it.loggedItem.proteinG, 0);
    const totalSodiumMg = plateItems.reduce((s, it) => s + it.loggedItem.sodiumMg, 0);

    // Build personalized reason
    let reason: string;
    const prevMealItem =
      usage.todayMeals.length > 0 ? usage.todayMeals[usage.todayMeals.length - 1].items[0]?.name : "";

    if (lang === "te") {
      if (prevMealItem && heavyCarbsToday) {
        reason = `ఇంతకుముందు మీరు ${prevMealItem} తీసుకున్నారు కాబట్టి ఈ భోజనంలో కార్బ్స్ తక్కువగా ఉంచాము.`;
      } else if (profile?.labs?.hba1c) {
        reason = `మీ HbA1c (${profile.labs.hba1c}) దృష్ట్యా తక్కువ GI మరియు ఫైబర్ ఎక్కువ ఉన్న ప్లేట్.`;
      } else {
        reason = `తక్కువ నూనె, సమతుల్య ప్రోటీన్ మరియు కూరగాయలతో కూడిన ఆరోగ్యకరమైన భోజనం.`;
      }
    } else {
      if (prevMealItem && heavyCarbsToday) {
        reason = `You had ${prevMealItem} earlier, so this plate keeps carbs light and adds extra fibre.`;
      } else if (profile?.labs?.hba1c) {
        reason = `Low-GI, high-fibre plate tuned for your HbA1c (${profile.labs.hba1c}).`;
      } else if (profile?.labs?.bp) {
        reason = `Low-salt, gentle plate tuned for your BP (${profile.labs.bp}).`;
      } else {
        reason = `Balanced low-oil plate with steady fibre and protein.`;
      }
    }

    const title =
      lang === "te"
        ? `ఆప్షన్ ${i + 1}: ${staple.names.te}`
        : `Option ${i + 1}: ${staple.names.en}`;

    mealOptions.push({
      id: `opt-${meal}-${i + 1}`,
      title,
      meal,
      items: plateItems,
      reason,
      romanizedReason:
        lang === "te"
          ? `${staple.names["te-rom"] || staple.names.en} tho ${curry.names["te-rom"] || curry.names.en} mariyu ${protein.names["te-rom"] || protein.names.en}.`
          : undefined,
      totalCarbsG,
      totalProteinG,
      totalSodiumMg,
      balanceTip: reason,
    });
  }

  return {
    meal,
    inferredFromClock,
    options: mealOptions,
    profileIncomplete: !profile || profile.conditions.length === 0,
  };
}

export function getQuantityGuidance(
  foodId: string,
  meal: MealSlot,
  profile: UserProfile | null,
  lang: LangCode
): QuantityGuidance | null {
  const food = getFoodById(foodId);
  if (!food) return null;

  const tier = getProfileTier(profile);
  const qRule = (
    rulesJson.quantities as Record<
      string,
      {
        unitEn: string;
        unitTe: string;
        unitTeRom: string;
        breakfast?: Record<ProfileTier, number>;
        lunch?: Record<ProfileTier, number>;
        dinner?: Record<ProfileTier, number>;
        hardStop?: number;
      }
    >
  )[foodId];

  const pairing = getPairingGuidance(foodId, profile, lang);

  if (!qRule) {
    const portion = getLocalizedPortion(food, lang);
    return {
      foodId,
      foodName: food.names[lang] || food.names.en,
      number: 1,
      unit: portion,
      headline: portion,
      hardStopNote:
        lang === "te"
          ? "రోజుకు 1 పరిమాణానికి మించి తినకండి."
          : "Do not exceed 1 standard serving per meal.",
      withItems: pairing?.bestPairings ?? [],
      limitItems: pairing?.limitPairings ?? [],
      reason:
        lang === "te"
          ? `${portion} తీసుకొని, దాంతో కూర మరియు పప్పు జతచేయండి.`
          : `${portion} for ${meal}. Pair with 1 katori vegetable curry and half katori dal.`,
      romanizedText: `${food.names["te-rom"] || food.names.en}: ${food.portions?.["te-rom"] || portion}.`,
      rulesNotice: rulesJson.quantitiesNotice,
    };
  }

  const mealCounts = (qRule as unknown as Record<string, { strict: number; moderate: number; relaxed: number } | undefined>)[meal] || qRule.dinner || qRule.lunch || { strict: 1, moderate: 2, relaxed: 2 };
  const num = mealCounts[tier];
  const unit = lang === "te" ? qRule.unitTe : qRule.unitEn;
  const headline = `${num} ${unit}`;
  const hardStop = qRule.hardStop ?? num + 1;

  const withItems = pairing?.bestPairings ?? [
    lang === "te" ? "1 గిన్నె కూర" : "1 katori vegetable curry",
    lang === "te" ? "అర గిన్నె పప్పు" : "half katori dal",
  ];

  const mealWordTe =
    meal === "breakfast"
      ? "ఉదయం"
      : meal === "lunch"
      ? "మధ్యాహ్నం"
      : meal === "snack"
      ? "సాయంత్రం"
      : "రాత్రి";

  const reason =
    lang === "te"
      ? `${mealWordTe} ${num} ${qRule.unitTe} తినండి. వీటితో 1 గిన్నె కూర మరియు అర గిన్నె పప్పు తీసుకోండి.`
      : `${num} ${qRule.unitEn} for ${meal}. Have them with 1 katori vegetable curry, half katori dal, and a small salad.`;

  const hardStopNote =
    lang === "te"
      ? `${hardStop} కంటే ఎక్కువ తినకండి.`
      : `Do not go above ${hardStop}.`;

  return {
    foodId,
    foodName: food.names[lang] || food.names.en,
    number: num,
    unit,
    headline,
    hardStopNote,
    withItems,
    limitItems: pairing?.limitPairings ?? [],
    reason,
    romanizedText: `${num} ${qRule.unitTeRom} ${meal === "dinner" ? "ratriki" : "ki"}. 1 ginne koora mariyu ara ginne pappu tho tinandi.`,
    rulesNotice: rulesJson.quantitiesNotice,
  };
}

export function getPairingGuidance(
  foodId: string,
  profile: UserProfile | null,
  lang: LangCode,
  companionData?: CompanionData
): PairingGuidance | null {
  const food = getFoodById(foodId);
  if (!food) return null;

  const pRule = (
    rulesJson.pairings as Record<
      string,
      {
        best: string[];
        limitAvoid: string[];
        cookingEn: string;
        cookingTe: string;
        cookingTeRom: string;
      }
    >
  )[foodId];

  // Count user's previously chosen foods so allowed favorites rank higher
  const favCount = new Map<string, number>();
  if (companionData) {
    for (const m of companionData.meals) {
      for (const it of m.items) {
        favCount.set(it.id, (favCount.get(it.id) || 0) + 1);
      }
    }
  }

  const candidateBestIds = pRule?.best ?? ["bhindi", "cabbage_curry", "moong_dal"];
  const candidateLimitIds = pRule?.limitAvoid ?? ["creamy_paneer", "pickle_mango"];

  const bestFoods = candidateBestIds
    .map((id) => getFoodById(id))
    .filter((f): f is FoodEntry => Boolean(f))
    .filter((f) => isFoodAllowed(f, profile, new Set()))
    .sort((a, b) => (favCount.get(b.id) || 0) - (favCount.get(a.id) || 0))
    .slice(0, 3);

  const limitFoods = candidateLimitIds
    .map((id) => getFoodById(id))
    .filter((f): f is FoodEntry => Boolean(f))
    .slice(0, 2);

  const bestPairings = bestFoods.map((f) => f.names[lang] || f.names.en);
  const limitPairings = limitFoods.map((f) => f.names[lang] || f.names.en);
  const cookingMethod =
    lang === "te"
      ? pRule?.cookingTe || "చాలా తక్కువ నూనెతో వండినవి, వేపుడు లేకుండా."
      : pRule?.cookingEn || "Cooked with very little oil, not deep fried.";

  const reason =
    lang === "te"
      ? `${food.names.te} తో ${bestPairings.join(", ")} చాలా మంచిది. ${limitPairings.join(", ")} తగ్గించండి.`
      : `Best with ${food.names.en}: ${bestPairings.join(", ")}. Limit ${limitPairings.join(", ")} (high oil, cream, or salt).`;

  return {
    foodId,
    foodName: food.names[lang] || food.names.en,
    bestPairings,
    limitPairings,
    cookingMethod,
    reason,
    romanizedText:
      lang === "te"
        ? `${food.names["te-rom"] || food.names.en} tho ${bestFoods.map((f) => f.names["te-rom"] || f.names.en).join(", ")} manchidi.`
        : undefined,
    rulesNotice: rulesJson.quantitiesNotice,
  };
}
