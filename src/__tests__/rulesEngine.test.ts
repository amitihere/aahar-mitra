import { evaluateFood, compareFoods } from "@/lib/rulesEngine";
import { getFoodById } from "@/lib/foodDb";
import { DEMO_PROFILES, UserProfile } from "@/lib/profileStore";

const ravi = DEMO_PROFILES[0]; // Diabetes, HbA1c 8.2, metformin
const leela = DEMO_PROFILES[1]; // Hypertension, BP 148/94
const suresh = DEMO_PROFILES[2]; // High cholesterol, LDL 162, nut allergy

describe("rulesEngine", () => {
  it("evaluates mango as LIMIT for Ravi (diabetes, medium GI, HbA1c 8.2)", () => {
    const res = evaluateFood("mango", ravi, "en");
    expect(res.verdict).toBe("limit");
    expect(res.portion).toBeTruthy();
    expect(res.alternatives.length).toBeGreaterThan(0);
    expect(res.rulesNotice).toContain("dietitian");
  });

  it("evaluates white rice as AVOID for Ravi (high GI + HbA1c >= 8.0)", () => {
    const res = evaluateFood("rice_white", ravi, "en");
    expect(res.verdict).toBe("avoid");
  });

  it("compares white rice vs chapati and prefers chapati for Ravi", () => {
    const rice = getFoodById("rice_white")!;
    const chapati = getFoodById("chapati")!;
    const cmp = compareFoods(rice, chapati, ravi, "en");
    expect(cmp.chosenFood.id).toBe("chapati");
    expect(cmp.result.verdict).toBe("limit");
  });

  it("evaluates coconut water as SAFE for Ravi", () => {
    const res = evaluateFood("coconut_water", ravi, "en");
    expect(res.verdict).toBe("safe");
  });

  it("evaluates bitter gourd as SAFE for Ravi", () => {
    const res = evaluateFood("bitter_gourd", ravi, "en");
    expect(res.verdict).toBe("safe");
  });

  it("evaluates mango pickle as AVOID for Leela (hypertension, high sodium)", () => {
    const res = evaluateFood("pickle_mango", leela, "en");
    expect(res.verdict).toBe("avoid");
  });

  it("enforces allergy override on groundnuts and almonds for Suresh (nut allergy)", () => {
    const peanuts = evaluateFood("groundnuts", suresh, "en");
    expect(peanuts.verdict).toBe("avoid");
    expect(peanuts.allergyAlert).toBe(true);
    // Should NOT recommend almonds as an alternative to peanuts for a nut-allergic user
    expect(peanuts.alternatives).not.toContain("Almonds");

    const almonds = evaluateFood("almonds", suresh, "en");
    expect(almonds.verdict).toBe("avoid");
    expect(almonds.allergyAlert).toBe(true);
  });

  it("returns localized Hindi and Telugu reasons", () => {
    const hiRes = evaluateFood("mango", ravi, "hi");
    expect(hiRes.reason).toMatch(/[\u0900-\u097F]/);

    const teRes = evaluateFood("mango", ravi, "te");
    expect(teRes.reason).toMatch(/[\u0C00-\u0C7F]/);
  });

  it("gives conservative advice when profile is missing or stale", () => {
    const missing = evaluateFood("rice_white", null, "en");
    expect(missing.profileWarning).toBe(true);
    expect(missing.verdict).toBe("avoid");

    const staleProfile: UserProfile = {
      ...ravi,
      updatedAt: Date.now() - 120 * 24 * 60 * 60 * 1000,
    };
    const stale = evaluateFood("bitter_gourd", staleProfile, "en");
    expect(stale.profileWarning).toBe(true);
    expect(stale.verdict).toBe("limit");
  });

  it("flags unknown food without inventing data", () => {
    const res = evaluateFood("non_existent_food", ravi, "en");
    expect(res.unknownFood).toBe(true);
    expect(res.portion).toBe("");
  });
});
