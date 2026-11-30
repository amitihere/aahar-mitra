import type { LangCode } from "@/i18n";
import type { MealSlot, LoggedFoodItem } from "./companionStore";
import type { ConversationContextTurn } from "./providers/types";

export interface MealPlateItem {
  foodId: string;
  name: string;
  quantityText: string;
  role: "staple" | "protein" | "curry" | "side" | "drink";
  loggedItem: LoggedFoodItem;
}

export interface MealOption {
  id: string;
  title: string;
  meal: MealSlot;
  items: MealPlateItem[];
  reason: string;
  romanizedReason?: string;
  totalCarbsG: number;
  totalProteinG: number;
  totalSodiumMg: number;
  balanceTip: string;
}

export interface ConversationState {
  lastFoods: string[];
  lastMeal: MealSlot | null;
  lastIntent: string | null;
  lastOptions: MealOption[];
  activeOptionIndex: number;
  pendingQuestion: string | null;
  language: LangCode;
  recentTurns: ConversationContextTurn[];
}

const CONV_STORAGE_KEY = "aahar_mitra_conv_state_v1";

export function createEmptyConversationState(lang: LangCode = "en"): ConversationState {
  return {
    lastFoods: [],
    lastMeal: null,
    lastIntent: null,
    lastOptions: [],
    activeOptionIndex: 0,
    pendingQuestion: null,
    language: lang,
    recentTurns: [],
  };
}

export function loadConversationState(fallbackLang: LangCode = "en"): ConversationState {
  if (typeof window === "undefined") return createEmptyConversationState(fallbackLang);
  try {
    const raw = localStorage.getItem(CONV_STORAGE_KEY);
    if (!raw) return createEmptyConversationState(fallbackLang);
    const parsed = JSON.parse(raw) as Partial<ConversationState>;
    return {
      lastFoods: Array.isArray(parsed.lastFoods) ? parsed.lastFoods : [],
      lastMeal: parsed.lastMeal ?? null,
      lastIntent: parsed.lastIntent ?? null,
      lastOptions: Array.isArray(parsed.lastOptions) ? parsed.lastOptions : [],
      activeOptionIndex: typeof parsed.activeOptionIndex === "number" ? parsed.activeOptionIndex : 0,
      pendingQuestion: parsed.pendingQuestion ?? null,
      language: parsed.language === "te" ? "te" : "en",
      recentTurns: Array.isArray(parsed.recentTurns) ? parsed.recentTurns.slice(-5) : [],
    };
  } catch {
    return createEmptyConversationState(fallbackLang);
  }
}

export function saveConversationState(state: ConversationState): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed: ConversationState = {
      ...state,
      recentTurns: state.recentTurns.slice(-5),
    };
    localStorage.setItem(CONV_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function clearConversationState(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CONV_STORAGE_KEY);
}
