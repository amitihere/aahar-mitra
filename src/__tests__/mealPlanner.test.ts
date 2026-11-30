import { runDietPipeline } from "@/lib/dietEngine";
import { DEMO_PROFILES } from "@/lib/profileStore";
import { createEmptyConversationState } from "@/lib/conversationState";
import type { CompanionData } from "@/lib/companionStore";
import { getFoodById } from "@/lib/foodDb";

const ravi = DEMO_PROFILES[0]; // Type 2 diabetes, HbA1c 8.2
const suresh = DEMO_PROFILES[2]; // High cholesterol, nut allergy

describe("mealPlanner, quantity, pairing & conversation memory", () => {
  it("resolves 'how many?' after a ragi roti turn with concrete number and pairing", () => {
    const turn1 = runDietPipeline("Can I eat ragi roti?", ravi, "en");
    expect(turn1.kind).toBe("verdict");
    expect(turn1.updatedState.lastFoods).toContain("ragi_roti");

    const turn2 = runDietPipeline(
      "how many?",
      ravi,
      "en",
      [],
      "en",
      turn1.updatedState
    );
    expect(turn2.kind).toBe("quantity");
    expect(turn2.quantityGuidance?.number).toBeGreaterThanOrEqual(1);
    expect(turn2.quantityGuidance?.withItems.length).toBeGreaterThan(0);
  });

  it("returns 3 complete meal options for 'what to eat for dinner' (no generic clarify)", () => {
    const res = runDietPipeline("what to eat for dinner", ravi, "en");
    expect(res.kind).toBe("meal_plan");
    expect(res.mealPlan?.options.length).toBe(3);
    for (const opt of res.mealPlan!.options) {
      expect(opt.items.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("answers 'how many chapatis for dinner' with 2 chapatis and curry/dal", () => {
    const res = runDietPipeline("how many chapatis for dinner", ravi, "en");
    expect(res.kind).toBe("quantity");
    expect(res.quantityGuidance?.number).toBe(2);
    expect(res.quantityGuidance?.headline.toLowerCase()).toContain("chapati");
    expect(res.quantityGuidance?.reason.toLowerCase()).toContain("curry");
  });

  it("answers 'with which curry?' after chapati with 2-3 pairings and limit items", () => {
    const t1 = runDietPipeline("how many chapatis for dinner", ravi, "en");
    const t2 = runDietPipeline("with which curry?", ravi, "en", [], "en", t1.updatedState);
    expect(t2.kind).toBe("pairing");
    expect(t2.pairingGuidance?.bestPairings.length).toBeGreaterThanOrEqual(2);
    expect(t2.pairingGuidance?.limitPairings.length).toBeGreaterThanOrEqual(1);
  });

  it("infers dinner at 8 pm when user says 'what to eat'", () => {
    const eightPm = new Date("2026-11-30T20:00:00");
    const res = runDietPipeline(
      "what to eat",
      ravi,
      "en",
      [],
      "en",
      createEmptyConversationState("en"),
      { meals: [], readings: [], activities: [] },
      new Set(),
      eightPm
    );
    expect(res.kind).toBe("meal_plan");
    expect(res.mealPlan?.meal).toBe("dinner");
    expect(res.mealPlan?.inferredFromClock).toBe(true);
    expect(res.spokenText.toLowerCase()).toContain("dinner");
  });

  it("handles 'dinner ki em tinali' in Telugu with meal card", () => {
    const res = runDietPipeline("dinner ki em tinali", ravi, "en");
    expect(res.replyLang).toBe("te");
    expect(res.kind).toBe("meal_plan");
    expect(res.mealPlan?.options.length).toBe(3);
    expect(res.spokenText).toMatch(/[\u0C00-\u0C7F]/);
  });

  it("supports 'next option' -> 'I'll have this' -> personalized next meal", () => {
    const t1 = runDietPipeline("what to eat for dinner", ravi, "en");
    const t2 = runDietPipeline("next option", ravi, "en", [], "en", t1.updatedState);
    expect(t2.kind).toBe("meal_plan");
    expect(t2.activeOptionIndex).toBe(1);

    const t3 = runDietPipeline("I'll have this", ravi, "en", [], "en", t2.updatedState);
    expect(t3.kind).toBe("meal_log");
    expect(t3.mealLog?.items.length).toBeGreaterThanOrEqual(3);

    const todayKey = new Date().toISOString().slice(0, 10);
    const companion: CompanionData = {
      meals: [
        {
          id: "m1",
          timestamp: Date.now(),
          dateKey: todayKey,
          slot: "breakfast",
          items: [
            {
              id: "idli",
              name: "Idli",
              portion: "3 idlis",
              grams: 150,
              carbsG: 65,
              proteinG: 5,
              sodiumMg: 300,
              satFatG: 0.2,
              calories: 280,
            },
          ],
          rawText: "I had idli for breakfast",
          balanceTip: "",
        },
      ],
      readings: [],
      activities: [],
    };
    const t4 = runDietPipeline(
      "what to eat for lunch",
      ravi,
      "en",
      [],
      "en",
      t3.updatedState,
      companion
    );
    expect(t4.kind).toBe("meal_plan");
    expect(t4.mealPlan?.options[0].reason.toLowerCase()).toContain("idli");
  });

  it("excludes all nut-containing foods for Suresh (nut allergy)", () => {
    const res = runDietPipeline("what to eat for dinner", suresh, "en");
    for (const opt of res.mealPlan!.options) {
      for (const item of opt.items) {
        const entry = getFoodById(item.foodId);
        expect(entry?.allergens).not.toContain("peanut");
        expect(entry?.allergens).not.toContain("tree-nuts");
      }
    }
  });

  it("asks one targeted meal question with meal chips at ambiguous boundary time with no state", () => {
    const boundary = new Date("2026-11-30T10:45:00");
    const res = runDietPipeline(
      "what to eat",
      ravi,
      "en",
      [],
      "en",
      createEmptyConversationState("en"),
      { meals: [], readings: [], activities: [] },
      new Set(),
      boundary
    );
    expect(res.kind).toBe("meal_clarify");
    expect(res.mealClarifySlots).toEqual(["breakfast", "lunch", "snack", "dinner"]);
  });
});
