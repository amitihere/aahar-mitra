export type MealSlot = "breakfast" | "lunch" | "snack" | "dinner";

export interface LoggedFoodItem {
  id: string;
  name: string;
  portion: string;
  grams: number;
  carbsG: number;
  proteinG: number;
  sodiumMg: number;
  satFatG: number;
  calories: number;
}

export interface MealLogEntry {
  id: string;
  timestamp: number;
  dateKey: string;
  slot: MealSlot;
  items: LoggedFoodItem[];
  rawText: string;
  balanceTip: string;
}

export type HealthReadingType = "fasting_sugar" | "pp_sugar" | "bp" | "weight";

export interface HealthReadingEntry {
  id: string;
  timestamp: number;
  dateKey: string;
  type: HealthReadingType;
  valueText: string;
  numericValue?: number;
  unit: string;
  rawText: string;
}

export type ActivityType = "walking" | "yoga" | "stretching" | "exercise";

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  dateKey: string;
  activityType: ActivityType;
  durationMin: number;
  rawText: string;
}

export interface CompanionData {
  meals: MealLogEntry[];
  readings: HealthReadingEntry[];
  activities: ActivityLogEntry[];
}

const STORAGE_KEY = "aahar_mitra_companion_v1";

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function inferMealSlot(text: string, date = new Date()): MealSlot {
  const low = text.toLowerCase();
  if (/(breakfast|morning|subah|nashta|udayam|tiffin|नाश्ता|सुबह|ఉదయం|టిఫిన్)/.test(low)) {
    return "breakfast";
  }
  if (/(lunch|afternoon|dopahar|madhyahnam|दोपहर|लंच|మధ్యాహ్నం)/.test(low)) {
    return "lunch";
  }
  if (/(dinner|night|raat|ratri|rat|రాత్రి|డిన్నర్|रात|डिनर)/.test(low)) {
    return "dinner";
  }
  if (/(snack|evening|shaam|chai|tea time|సాయంత్రం|స్నాక్|शाम)/.test(low)) {
    return "snack";
  }
  const hour = date.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 15) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}

export function loadCompanionData(): CompanionData {
  if (typeof window === "undefined") {
    return { meals: [], readings: [], activities: [] };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { meals: [], readings: [], activities: [] };
    const parsed = JSON.parse(raw) as Partial<CompanionData>;
    return {
      meals: Array.isArray(parsed.meals) ? parsed.meals : [],
      readings: Array.isArray(parsed.readings) ? parsed.readings : [],
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    };
  } catch {
    return { meals: [], readings: [], activities: [] };
  }
}

export function saveCompanionData(data: CompanionData): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCompanionData(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_KEY);
}
