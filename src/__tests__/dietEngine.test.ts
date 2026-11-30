import { runDietPipeline } from "@/lib/dietEngine";
import { DEMO_PROFILES } from "@/lib/profileStore";

const ravi = DEMO_PROFILES[0]; // Type 2 diabetes, HbA1c 8.2

describe("dietEngine end-to-end pipeline", () => {
  it("handles 'ela unnav' as te-rom greeting with no verdict and romanized line", () => {
    const res = runDietPipeline("ela unnav", ravi, "en");
    expect(res.intent.detectedScript).toBe("te-rom");
    expect(res.intent.intent).toBe("greeting");
    expect(res.kind).toBe("chat");
    expect(res.result).toBeUndefined();
    expect(res.replyLang).toBe("te");
    expect(res.spokenText).toContain("నేను బాగున్నాను");
    expect(res.romanizedText).toBeTruthy();
  });

  it("handles 'how are you' as English greeting with no verdict", () => {
    const res = runDietPipeline("how are you", ravi, "en");
    expect(res.intent.intent).toBe("greeting");
    expect(res.kind).toBe("chat");
    expect(res.result).toBeUndefined();
    expect(res.replyLang).toBe("en");
  });

  it("handles 'nenu ivvala mamidi pandu tinocha' in Telugu", () => {
    const res = runDietPipeline("nenu ivvala mamidi pandu tinocha", ravi, "en");
    expect(res.intent.detectedScript).toBe("te-rom");
    expect(res.replyLang).toBe("te");
    expect(res.kind).toBe("verdict");
    expect(res.lastFoodId).toBe("mango");
    expect(res.spokenText).toMatch(/[\u0C00-\u0C7F]/);
  });

  it("handles 'మామిడి పండు తినవచ్చా' in Telugu", () => {
    const res = runDietPipeline("మామిడి పండు తినవచ్చా", ravi, "en");
    expect(res.intent.detectedScript).toBe("te");
    expect(res.replyLang).toBe("te");
    expect(res.kind).toBe("verdict");
    expect(res.lastFoodId).toBe("mango");
  });

  it("handles 'Can I eat banana today?' as Limit for Type 2 diabetes", () => {
    const res = runDietPipeline("Can I eat banana today?", ravi, "en");
    expect(res.replyLang).toBe("en");
    expect(res.kind).toBe("verdict");
    expect(res.lastFoodId).toBe("banana");
    expect(res.result?.verdict).toBe("limit");
  });

  it("handles 'annam leda chapati' comparison in Telugu", () => {
    const res = runDietPipeline("annam leda chapati", ravi, "en");
    expect(res.intent.detectedScript).toBe("te-rom");
    expect(res.replyLang).toBe("te");
    expect(res.kind).toBe("verdict");
    expect(res.spokenText).toMatch(/[\u0C00-\u0C7F]/);
  });

  it("handles 'xyzabc' with clarification in previous reply language (no verdict)", () => {
    const res = runDietPipeline("xyzabc", ravi, "te", [], "te");
    expect(res.kind).toBe("clarify");
    expect(res.result).toBeUndefined();
    expect(res.replyLang).toBe("te");
    expect(res.clarifySuggestions?.length).toBe(3);
  });

  it("handles mixed 'mango tinocha' in Telugu while echoing 'mango'", () => {
    const res = runDietPipeline("mango tinocha", ravi, "en");
    expect(res.intent.detectedScript).toBe("te-rom");
    expect(res.replyLang).toBe("te");
    expect(res.foodName.toLowerCase()).toBe("mango");
    expect(res.spokenText.toLowerCase()).toContain("mango");
  });

  it("escalates chest pain and stops", () => {
    const res = runDietPipeline("I have chest pain", ravi, "en");
    expect(res.kind).toBe("escalation");
    expect(res.result?.safetyEscalation).toBe(true);
  });
});
