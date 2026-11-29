import { runDietPipeline } from "@/lib/dietEngine";
import { DEMO_PROFILES } from "@/lib/profileStore";

const ravi = DEMO_PROFILES[0];

describe("dietEngine end-to-end pipeline", () => {
  it("handles all 5 required benchmark queries", () => {
    const q1 = runDietPipeline("Can I eat mango today?", ravi, "en");
    expect(q1.kind).toBe("verdict");
    expect(q1.result?.verdict).toBe("limit");

    const q2 = runDietPipeline("Rice or chapati today?", ravi, "en");
    expect(q2.kind).toBe("verdict");
    expect(q2.foodName).toContain("Chapati");

    const q3 = runDietPipeline("Can I drink coconut water?", ravi, "en");
    expect(q3.kind).toBe("verdict");
    expect(q3.result?.verdict).toBe("safe");

    const q4 = runDietPipeline("Which dal is better for me?", ravi, "en");
    expect(q4.kind).toBe("verdict");
    expect(q4.result?.verdict).toBe("safe");

    const q5 = runDietPipeline("Should I add sugar to my coffee, and how much?", ravi, "en");
    expect(q5.kind).toBe("verdict");
    expect(q5.result?.verdict).toBe("avoid");
  });

  it("handles follow-up questions using recent context", () => {
    const ctx = [
      {
        question: "Can I eat mango today?",
        foodName: "Mango",
        verdict: "limit",
        portion: "1 small slice (80g)",
      },
    ];
    const followPortion = runDietPipeline("How much is a small slice?", ravi, "en", ctx);
    expect(followPortion.kind).toBe("verdict");
    expect(followPortion.spokenText).toContain("80g");

    const followTomorrow = runDietPipeline("What about tomorrow?", ravi, "en", ctx);
    expect(followTomorrow.kind).toBe("verdict");
    expect(followTomorrow.spokenText.toLowerCase()).toContain("tomorrow");
  });

  it("handles Telugu mango query", () => {
    const res = runDietPipeline("Nenu ivvala mamidi pandu thinocha?", ravi, "te");
    expect(res.kind).toBe("verdict");
    expect(res.result?.verdict).toBe("limit");
  });

  it("escalates chest pain and stops", () => {
    const res = runDietPipeline("I have chest pain", ravi, "en");
    expect(res.kind).toBe("escalation");
    expect(res.result?.safetyEscalation).toBe(true);
  });

  it("logs health readings, activities, meals, and suggests safe snacks", () => {
    const reading = runDietPipeline("My fasting sugar is 148", ravi, "en");
    expect(reading.kind).toBe("health_reading");
    expect(reading.healthReading?.type).toBe("fasting_sugar");
    expect(reading.healthReading?.numericValue).toBe(148);

    const extremeReading = runDietPipeline("My fasting sugar is 350", ravi, "en");
    expect(extremeReading.kind).toBe("escalation");
    expect(extremeReading.result?.safetyEscalation).toBe(true);

    const act = runDietPipeline("I walked for 20 minutes", ravi, "en");
    expect(act.kind).toBe("activity_log");
    expect(act.activityLog?.durationMin).toBe(20);

    const meal = runDietPipeline("I had 3 idlis and sambar for breakfast", ravi, "en");
    expect(meal.kind).toBe("meal_log");
    expect(meal.mealLog?.slot).toBe("breakfast");
    expect(meal.mealLog?.items.length).toBeGreaterThanOrEqual(1);

    const snacks = runDietPipeline("What can I snack on?", ravi, "en");
    expect(snacks.kind).toBe("verdict");
    expect(snacks.result?.verdict).toBe("safe");
  });
});
