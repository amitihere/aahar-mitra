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
  it("matches English, Telugu script, and romanized mango", () => {
    expect(matchFood("mango")[0].id).toBe("mango");
    expect(matchFood("mamidi")[0].id).toBe("mango");
    expect(matchFood("మామిడి")[0].id).toBe("mango");
  });

  it("matches chapati with edit distance 1 (chapathi)", () => {
    const res = matchFood("chapathi");
    expect(res.some((r) => r.id === "chapati")).toBe(true);
  });

  it("never matches short/random tokens or unknown words", () => {
    expect(matchFood("ela").length).toBe(0);
    expect(matchFood("xyzabc").length).toBe(0);
    expect(matchFood("singara").length).toBe(0);
  });
});

describe("extractFoodItems & analyzeFoodQuery", () => {
  it("does NOT false-match 'ela unnav' to banana or any food", () => {
    expect(analyzeFoodQuery("ela unnav").foods.length).toBe(0);
  });

  it("handles romanized and Telugu script mango queries", () => {
    const rom = analyzeFoodQuery("nenu ivvala mamidi pandu tinocha");
    expect(rom.foods[0].id).toBe("mango");

    const te = analyzeFoodQuery("మామిడి పండు తినవచ్చా");
    expect(te.foods[0].id).toBe("mango");
  });

  it("echoes matched English food term in mixed Tanglish", () => {
    const mixed = analyzeFoodQuery("mango tinocha");
    expect(mixed.foods[0].id).toBe("mango");
    expect(mixed.matchedTerms["mango"]).toBe("mango");
  });

  it("extracts both rice and chapati in 'annam leda chapati'", () => {
    const foods = extractFoodItems("annam leda chapati");
    const ids = foods.map((f) => f.id);
    expect(ids).toContain("rice_white");
    expect(ids).toContain("chapati");
  });

  it("detects generic dal query and coffee+sugar query", () => {
    expect(analyzeFoodQuery("Which dal is better for me?").isDalQuery).toBe(true);
    expect(analyzeFoodQuery("Should I add sugar to my coffee, and how much?").isCoffeeSugarQuery).toBe(true);
  });

  it("flags uncertain fuzzy match for confirmation", () => {
    const res = analyzeFoodQuery("mamido");
    expect(res.uncertainCandidates?.length).toBe(2);
  });
});
