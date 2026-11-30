import rawFoods from "@/data/foods.json";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type FoodRole = "staple" | "protein" | "curry" | "side" | "drink" | "fruit" | "snack";

export interface FoodEntry {
  id: string;
  names: Record<string, string>;
  romanized: string[];
  category: string;
  role?: FoodRole;
  mealTypes?: MealType[];
  glycemicCategory: "low" | "medium" | "high";
  carbsPer100g: number;
  sodiumMg: number;
  saturatedFatG: number;
  allergens: string[];
  portion: string;
  portions?: {
    en: string;
    te: string;
    "te-rom": string;
  };
  portionGrams: number;
  alternatives: string[];
  tags: string[];
}

export const foods: FoodEntry[] = rawFoods as FoodEntry[];

export function getFoodById(id: string): FoodEntry | undefined {
  return foods.find((f) => f.id === id);
}
