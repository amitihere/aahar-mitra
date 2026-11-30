import { detectLanguage } from "@/lib/languageDetector";

describe("detectLanguage", () => {
  it("detects Telugu script", () => {
    expect(detectLanguage("మామిడి పండు తినవచ్చా").lang).toBe("te");
  });

  it("detects romanized Telugu (te-rom)", () => {
    expect(detectLanguage("ela unnav").lang).toBe("te-rom");
    expect(detectLanguage("nenu ivvala mamidi pandu tinocha").lang).toBe("te-rom");
    expect(detectLanguage("annam leda chapati").lang).toBe("te-rom");
  });

  it("detects mixed Tanglish with English food name", () => {
    expect(detectLanguage("mango tinocha").lang).toBe("te-rom");
  });

  it("detects English", () => {
    expect(detectLanguage("Can I eat banana today?").lang).toBe("en");
    expect(detectLanguage("how are you").lang).toBe("en");
  });
});
