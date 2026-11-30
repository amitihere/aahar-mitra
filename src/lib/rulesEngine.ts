import type { FoodEntry } from "./foodDb";
import type { UserProfile } from "./profileStore";
import { getFoodById } from "./foodDb";
import rulesJson from "@/data/rules.json";
import { t, LangCode } from "@/i18n";
import type { DecisionProvenance } from "@/features/health-records/domain/types"; // [health-records]
import {
  evaluateDocumentDietaryRestriction,
  resolveDecisionProvenance,
} from "@/features/health-records/domain/grounding"; // [health-records]

export type Verdict = "safe" | "limit" | "avoid";

export interface RulesResult {
  verdict: Verdict;
  reason: string;
  portion: string;
  alternatives: string[];
  allergyAlert: boolean;
  safetyEscalation: boolean;
  unknownFood: boolean;
  profileWarning?: boolean;
  sourceDocId?: string; // [health-records]
  provenance?: DecisionProvenance; // [health-records]
  noConfirmedReport?: boolean; // [health-records]
  rulesNotice: string;
}

const verdictWeight: Record<Verdict, number> = {
  safe: 0,
  limit: 1,
  avoid: 2,
};

function worst(a: Verdict, b: Verdict): Verdict {
  return verdictWeight[a] >= verdictWeight[b] ? a : b;
}

function perPortion(nutrientPer100g: number, portionGrams: number): number {
  return nutrientPer100g * (portionGrams / 100);
}

export function getLocalizedPortion(food: FoodEntry, lang: LangCode, halfPortion = false): string {
  const base = food.portions?.[lang] || food.portion;
  if (!halfPortion) return base;
  return lang === "te" ? `సగం (${base})` : `Half (${base})`;
}

const ALLERGY_SYNONYMS: Record<string, string[]> = {
  nut: ["peanut", "peanuts", "tree-nuts", "almond", "almonds", "groundnut", "groundnuts", "cashew", "walnut", "nut"],
  nuts: ["peanut", "peanuts", "tree-nuts", "almond", "almonds", "groundnut", "groundnuts", "cashew", "walnut", "nut"],
  peanut: ["peanut", "peanuts", "groundnut", "groundnuts", "nut", "nuts"],
  "tree-nuts": ["tree-nuts", "almond", "almonds", "cashew", "walnut", "nut", "nuts"],
  milk: ["milk", "dairy", "lactose", "curd", "paneer"],
  dairy: ["milk", "dairy", "lactose", "curd", "paneer"],
  wheat: ["wheat", "gluten"],
  gluten: ["wheat", "gluten"],
  egg: ["egg", "eggs"],
  fish: ["fish", "seafood"],
};

export function findMatchingAllergens(
  foodAllergens: string[],
  profileAllergies: string[]
): string[] {
  if (!foodAllergens.length || !profileAllergies.length) return [];

  const expandedProfileTokens = new Set<string>();
  for (const raw of profileAllergies) {
    const clean = raw.toLowerCase();
    expandedProfileTokens.add(clean);
    for (const token of clean.split(/[^a-z0-9-]+/).filter(Boolean)) {
      expandedProfileTokens.add(token);
      if (ALLERGY_SYNONYMS[token]) {
        ALLERGY_SYNONYMS[token].forEach((syn) => expandedProfileTokens.add(syn));
      }
    }
  }

  return foodAllergens.filter((fa) => {
    const low = fa.toLowerCase();
    if (expandedProfileTokens.has(low)) return true;
    for (const tok of expandedProfileTokens) {
      if (tok.length >= 3 && (low.includes(tok) || tok.includes(low))) return true;
    }
    return false;
  });
}

function getSafeAlternativeNames(
  altIds: string[],
  profile: UserProfile,
  lang: LangCode
): string[] {
  const names: string[] = [];
  for (const id of altIds) {
    const alt = getFoodById(id);
    if (!alt) continue;
    if (findMatchingAllergens(alt.allergens, profile.allergies ?? []).length > 0) {
      continue;
    }
    names.push(alt.names[lang] || alt.names.en);
  }
  return names;
}

interface ConditionResult {
  verdict: Verdict;
  reason: string;
  halfPortion?: boolean;
}

function evaluateDiabetes(
  food: FoodEntry,
  profile: UserProfile,
  lang: LangCode
): ConditionResult {
  const dRules = rulesJson.conditions.diabetes;
  const hba1c = profile.labs?.hba1c;
  const fasting = profile.labs?.fastingSugar;
  const strictMode =
    (typeof hba1c === "number" && hba1c >= dRules.hba1cThresholds.strict) ||
    (typeof fasting === "number" && fasting >= 140);
  const hba1cStr = typeof hba1c === "number" ? String(hba1c) : "high";

  if (food.glycemicCategory === "high") {
    return {
      verdict: strictMode ? "avoid" : (dRules.highGlycemic as Verdict),
      reason: strictMode
        ? t(lang, "reasonHighGiStrict", { hba1c: hba1cStr })
        : t(lang, "reasonHighGi"),
    };
  }

  if (food.glycemicCategory === "medium") {
    return {
      verdict: dRules.mediumGlycemic as Verdict, // "limit" even in strict mode, with half portion
      reason: strictMode
        ? t(lang, "reasonMedGiStrict", { hba1c: hba1cStr })
        : t(lang, "reasonMedGi"),
      halfPortion: strictMode,
    };
  }

  const carbsInPortion = perPortion(food.carbsPer100g, food.portionGrams);
  if (carbsInPortion > dRules.maxCarbsPerMeal) {
    return {
      verdict: "limit",
      reason: t(lang, "reasonMedGi"),
    };
  }

  return {
    verdict: dRules.lowGlycemic as Verdict,
    reason: t(lang, "reasonLowGi"),
  };
}

function evaluateHypertension(
  food: FoodEntry,
  _profile: UserProfile,
  lang: LangCode
): ConditionResult {
  const hRules = rulesJson.conditions.hypertension;
  const sodiumPerPortion = Math.round(perPortion(food.sodiumMg, food.portionGrams));

  if (sodiumPerPortion > hRules.highSodiumThreshold || food.sodiumMg >= 1500) {
    return {
      verdict: hRules.highSodium as Verdict,
      reason: t(lang, "reasonHighSodium", { mg: String(sodiumPerPortion) }),
    };
  }
  if (sodiumPerPortion > hRules.lowSodiumThreshold) {
    return {
      verdict: hRules.mediumSodium as Verdict,
      reason: t(lang, "reasonMedSodium", { mg: String(sodiumPerPortion) }),
    };
  }
  return {
    verdict: hRules.lowSodium as Verdict,
    reason: t(lang, "reasonLowSodium"),
  };
}

function evaluateHighCholesterol(
  food: FoodEntry,
  _profile: UserProfile,
  lang: LangCode
): ConditionResult {
  const cRules = rulesJson.conditions.high_cholesterol;
  const satFatPerPortion = perPortion(food.saturatedFatG, food.portionGrams);

  if (satFatPerPortion > cRules.highSatFatThreshold) {
    return {
      verdict: cRules.highSatFat as Verdict,
      reason: t(lang, "reasonHighSatFat", { g: satFatPerPortion.toFixed(1) }),
    };
  }
  if (satFatPerPortion > cRules.lowSatFatThreshold) {
    return {
      verdict: cRules.mediumSatFat as Verdict,
      reason: t(lang, "reasonMedSatFat", { g: satFatPerPortion.toFixed(1) }),
    };
  }
  return {
    verdict: cRules.lowSatFat as Verdict,
    reason: t(lang, "reasonLowSatFat"),
  };
}

export function evaluateFood(
  foodId: string,
  profile: UserProfile | null,
  lang: LangCode | string = "en"
): RulesResult {
  const safeLang: LangCode = lang === "te" ? "te" : "en";
  const rulesNotice = t(safeLang, "prototypeRulesNotice");
  const food = getFoodById(foodId);

  if (!food) {
    return {
      verdict: "limit",
      reason: t(safeLang, "unknownFood"),
      portion: "",
      alternatives: [],
      allergyAlert: false,
      safetyEscalation: false,
      unknownFood: true,
      rulesNotice,
    };
  }

  const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
  const isMissingOrStale =
    !profile ||
    !profile.consentGiven ||
    Date.now() - (profile.updatedAt || 0) > ninetyDaysMs;

  if (!profile) {
    const conservativeVerdict: Verdict =
      food.glycemicCategory === "high" || food.sodiumMg > 400 ? "avoid" : "limit";
    return {
      verdict: conservativeVerdict,
      reason: t(safeLang, "reasonMissingProfile"),
      portion: getLocalizedPortion(food, safeLang),
      alternatives: food.alternatives
        .map((id) => getFoodById(id))
        .filter((f): f is FoodEntry => Boolean(f))
        .map((f) => f.names[safeLang] || f.names.en),
      allergyAlert: false,
      safetyEscalation: false,
      unknownFood: false,
      profileWarning: true,
      noConfirmedReport: true, // [health-records]
      rulesNotice,
    };
  }

  // Allergy override — ALWAYS wins
  const matchedAllergens = findMatchingAllergens(
    food.allergens,
    profile.allergies ?? []
  );
  if (matchedAllergens.length > 0) {
    const safeAlts = getSafeAlternativeNames(food.alternatives, profile, safeLang);
    return {
      verdict: rulesJson.allergyOverride as Verdict,
      reason: t(safeLang, "reasonAllergy", { allergen: matchedAllergens.join(", ") }),
      portion: t(safeLang, "none"),
      alternatives: safeAlts,
      allergyAlert: true,
      safetyEscalation: false,
      unknownFood: false,
      profileWarning: isMissingOrStale,
      rulesNotice,
    };
  }

  // [health-records] Doctor dietary instructions from confirmed documents act as hard constraints
  const docRestriction = evaluateDocumentDietaryRestriction(food, profile, safeLang);
  if (docRestriction?.restricted) {
    const safeAlts = getSafeAlternativeNames(food.alternatives, profile, safeLang);
    return {
      verdict: "avoid",
      reason: docRestriction.reason,
      portion: t(safeLang, "none"),
      alternatives: safeAlts,
      allergyAlert: false,
      safetyEscalation: false,
      unknownFood: false,
      profileWarning: isMissingOrStale,
      sourceDocId: profile.labsSource?.documentId,
      rulesNotice,
    };
  }

  const conditions = profile.conditions ?? [];
  let finalVerdict: Verdict = "safe";
  const reasons: string[] = [];
  let useHalfPortion = false;

  for (const condition of conditions) {
    let res: ConditionResult | null = null;
    if (condition === "diabetes") res = evaluateDiabetes(food, profile, safeLang);
    else if (condition === "hypertension") res = evaluateHypertension(food, profile, safeLang);
    else if (condition === "high_cholesterol") res = evaluateHighCholesterol(food, profile, safeLang);

    if (res) {
      finalVerdict = worst(finalVerdict, res.verdict);
      reasons.push(res.reason);
      if (res.halfPortion) useHalfPortion = true;
    }
  }

  if (conditions.length === 0 || reasons.length === 0) {
    finalVerdict = rulesJson.conservativeDefault as Verdict;
    reasons.push(t(safeLang, "reasonNoConditions"));
  }

  if (isMissingOrStale) {
    if (finalVerdict === "safe") finalVerdict = "limit";
    reasons.unshift(t(safeLang, "profileStaleNotice"));
  }

  // [health-records] Attach confirmed report provenance & stale (>90d) check
  const prov = resolveDecisionProvenance(profile, safeLang);
  if (prov.hasConfirmedReport && prov.provenance) {
    if (prov.staleText) {
      reasons.unshift(prov.staleText);
    }
    if (prov.citationText) {
      reasons.unshift(prov.citationText);
    }
  }

  const safeAlts = getSafeAlternativeNames(food.alternatives, profile, safeLang);

  return {
    verdict: finalVerdict,
    reason: reasons.join(" "),
    portion: getLocalizedPortion(food, safeLang, useHalfPortion),
    alternatives: safeAlts,
    allergyAlert: false,
    safetyEscalation: false,
    unknownFood: false,
    profileWarning: isMissingOrStale || Boolean(prov.provenance?.isStale),
    sourceDocId: prov.provenance?.sourceDocId,
    provenance: prov.provenance,
    noConfirmedReport: !prov.hasConfirmedReport,
    rulesNotice,
  };
}

export function compareFoods(
  foodA: FoodEntry,
  foodB: FoodEntry,
  profile: UserProfile | null,
  lang: LangCode
): { result: RulesResult; chosenFood: FoodEntry; title: string } {
  const resA = evaluateFood(foodA.id, profile, lang);
  const resB = evaluateFood(foodB.id, profile, lang);

  const nameA = foodA.names[lang] || foodA.names.en;
  const nameB = foodB.names[lang] || foodB.names.en;

  const score = (v: Verdict) => verdictWeight[v];
  const aBetter =
    score(resA.verdict) < score(resB.verdict) ||
    (score(resA.verdict) === score(resB.verdict) &&
      foodA.carbsPer100g <= foodB.carbsPer100g);

  const betterFood = aBetter ? foodA : foodB;
  const otherFood = aBetter ? foodB : foodA;
  const betterRes = aBetter ? resA : resB;
  const betterName = betterFood.names[lang] || betterFood.names.en;
  const otherName = otherFood.names[lang] || otherFood.names.en;

  let summary: string;
  if (betterRes.verdict === "avoid") {
    const alt = betterRes.alternatives[0] || resA.alternatives[0] || resB.alternatives[0] || "ragi roti";
    summary = t(lang, "comparisonBothAvoid", { alt });
  } else if (betterRes.verdict === "limit" && resA.verdict === resB.verdict) {
    summary = t(lang, "comparisonBothLimit", { better: betterName });
  } else {
    summary = t(lang, "comparisonBetter", { better: betterName, other: otherName });
  }

  return {
    chosenFood: betterFood,
    title: `${nameA} ${t(lang, "or")} ${nameB}`,
    result: {
      ...betterRes,
      reason: `${summary} ${betterRes.reason}`.trim(),
    },
  };
}
