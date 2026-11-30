import { classifyIntent, detectUtteranceLanguage } from "@/lib/intentService";

describe("intentService", () => {
  it("classifies safety escalation in English, Hindi, and Telugu", () => {
    expect(classifyIntent("I have chest pain").intent).toBe("safety_escalation");
    expect(classifyIntent("मुझे सीने में दर्द है।").intent).toBe("safety_escalation");
    expect(classifyIntent("నాకు గుండె నొప్పిగా ఉంది.").intent).toBe("safety_escalation");
  });

  it("classifies non-diet medical dosage questions", () => {
    expect(classifyIntent("Should I increase my metformin dose?").intent).toBe("non_diet");
  });

  it("detects voice language switching commands", () => {
    const teRes = classifyIntent("switch to Telugu");
    expect(teRes.intent).toBe("language_switch");
    expect(teRes.targetLang).toBe("te");

    const enRes = classifyIntent("switch to English");
    expect(enRes.intent).toBe("language_switch");
    expect(enRes.targetLang).toBe("en");
  });

  it("classifies comparison queries across languages", () => {
    expect(classifyIntent("Rice or chapati today?").intent).toBe("comparison");
    expect(classifyIntent("అన్నం లేదా చపాతీ నాకు ఏది మంచిది?").intent).toBe("comparison");
  });

  it("detects utterance language for code-switching", () => {
    expect(detectUtteranceLanguage("Nenu ivvala mamidi pandu thinocha?", "en")).toBe("te");
    expect(detectUtteranceLanguage("నేను ఈవేళ మామిడి పండు తినొచ్చా?", "en")).toBe("te");
    expect(detectUtteranceLanguage("Can I eat mango today?", "en")).toBe("en");
  });

  it("classifies health readings, activity logs, meal logs, and snack queries", () => {
    expect(classifyIntent("My fasting sugar is 148").intent).toBe("health_reading");
    expect(classifyIntent("My BP is 130/85").intent).toBe("health_reading");
    expect(classifyIntent("I walked for 20 minutes").intent).toBe("activity_log");
    expect(classifyIntent("I had 3 idlis and sambar for breakfast").intent).toBe("meal_log");
    expect(classifyIntent("What can I snack on?").intent).toBe("snack_query");
  });
});
