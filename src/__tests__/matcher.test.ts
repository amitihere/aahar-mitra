import { matchFood, extractFoodItems, analyzeFoodQuery, normalizeText, editDistance } from "@/lib/matcher";

describe("normalizeText & editDistance", () => {
  it("strips Latin diacritics and punctuation", () => {
    expect(normalizeText("Mamiḍi pandu?!")).toBe("mamidi pandu");
  });

  it("computes Levenshtein edit distance", () => {
    expect(editDistance("mango", "mangoo")).toBe(1);
    expect(editDistance("chapati", "chapathi")).toBe(1);
  });
});

describe("matchFood", () => {
  it("matches English food names", () => {
    const res = matchFood("mango");
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].id).toBe("mango");
  });

  it("matches Telugu romanized name (mamidi)", () => {
    const res = matchFood("mamidi");
    expect(res[0].id).toBe("mango");
  });

  it("matches Telugu script name (మామిడి)", () => {
    const res = matchFood("మామిడి");
    expect(res[0].id).toBe("mango");
  });

  it("matches Hindi script and romanized names", () => {
    expect(matchFood("aam")[0].id).toBe("mango");
    expect(matchFood("आम")[0].id).toBe("mango");
  });

  it("matches chapati with spelling variation (chapathi)", () => {
    const res = matchFood("chapathi");
    expect(res.some((r) => r.id === "chapati")).toBe(true);
  });

  it("returns empty for unknown food (singara)", () => {
    expect(matchFood("singara").length).toBe(0);
  });
});

describe("extractFoodItems & analyzeFoodQuery", () => {
  it("handles Telugu code-switched mango query", () => {
    const res = analyzeFoodQuery("Nenu ivvala mamidi pandu thinocha?");
    expect(res.foods.length).toBeGreaterThan(0);
    expect(res.foods[0].id).toBe("mango");
  });

  it("extracts both rice and chapati in comparison query", () => {
    const foods = extractFoodItems("Rice or chapati today?");
    const ids = foods.map((f) => f.id);
    expect(ids).toContain("rice_white");
    expect(ids).toContain("chapati");
  });

  it("matches coconut water in English, Hindi, and Telugu", () => {
    expect(extractFoodItems("Can I drink coconut water?")[0].id).toBe("coconut_water");
    expect(extractFoodItems("क्या मैं नारियल पानी पी सकता हूँ?")[0].id).toBe("coconut_water");
    expect(extractFoodItems("kobbari neellu thagavacha")[0].id).toBe("coconut_water");
  });

  it("detects generic dal query", () => {
    const res = analyzeFoodQuery("Which dal is better for me?");
    expect(res.isDalQuery).toBe(true);
    expect(res.foods.length).toBeGreaterThanOrEqual(3);
  });

  it("detects coffee + sugar query", () => {
    const res = analyzeFoodQuery("Should I add sugar to my coffee, and how much?");
    expect(res.isCoffeeSugarQuery).toBe(true);
  });

  it("flags uncertain match for confirmation on fuzzy input", () => {
    const res = analyzeFoodQuery("mamido");
    expect(res.uncertainCandidates?.length).toBe(2);
  });
});
