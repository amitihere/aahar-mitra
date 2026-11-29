import rawFoods from "@/data/foods.json";

export interface FoodEntry {
  id: string;
  names: Record<string, string>;
  romanized: string[];
  category: string;
  glycemicCategory: "low" | "medium" | "high";
  carbsPer100g: number;
  sodiumMg: number;
  saturatedFatG: number;
  allergens: string[];
  portion: string;
  portionGrams: number;
  alternatives: string[];
  tags: string[];
}

export const foods: FoodEntry[] = rawFoods as FoodEntry[];

export function getFoodById(id: string): FoodEntry | undefined {
  return foods.find((f) => f.id === id);
}
