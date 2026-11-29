import Fuse from "fuse.js";
import { foods, FoodEntry, getFoodById } from "./foodDb";

interface SearchItem {
  id: string;
  text: string;
  normalized: string;
}

export interface MatchAnalysis {
  foods: FoodEntry[];
  uncertainCandidates?: [FoodEntry, FoodEntry];
  isDalQuery?: boolean;
  isCoffeeSugarQuery?: boolean;
}

/**
 * Normalize text across Latin and Indic scripts:
 * - Unicode NFKC + strip combining diacritics on Latin chars (keeps Indic matras intact)
 * - Lowercase and strip punctuation
 */
export function normalizeText(input: string): string {
  const nfkc = input.normalize("NFKC").toLowerCase();
  // Strip Latin combining marks while preserving Indic vowel signs/virama
  const stripped = nfkc.replace(/([a-z])\p{Mn}+/gu, "$1");
  return stripped
    .replace(/[?.,!'"():;।॥\-–—/\\|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Classic Levenshtein edit distance for short token verification.
 */
export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

let _index: Fuse<SearchItem> | null = null;
let _items: SearchItem[] | null = null;

function getItems(): SearchItem[] {
  if (_items) return _items;
  const items: SearchItem[] = [];
  for (const f of foods) {
    Object.values(f.names).forEach((n) => {
      const norm = normalizeText(n);
      if (norm) items.push({ id: f.id, text: n, normalized: norm });
    });
    f.romanized.forEach((r) => {
      const norm = normalizeText(r);
      if (norm) items.push({ id: f.id, text: r, normalized: norm });
    });
  }
  _items = items;
  return items;
}

function getIndex(): Fuse<SearchItem> {
  if (_index) return _index;
  _index = new Fuse(getItems(), {
    keys: ["normalized"],
    threshold: 0.36,
    includeScore: true,
    ignoreLocation: true,
    minMatchCharLength: 3,
  });
  return _index;
}

const STOP_WORDS = new Set([
  "can", "i", "eat", "drink", "today", "tomorrow", "have", "should", "add",
  "to", "my", "and", "how", "much", "is", "better", "for", "me", "which",
  "or", "the", "a", "an", "in", "with", "without", "what", "about", "small",
  "slice", "katori", "cup", "one", "two", "please", "tell", "give", "good",
  "bad", "safe", "ok", "okay", "will", "it", "this", "that",
  "had", "ate", "took", "just", "breakfast", "lunch", "dinner", "snack", "meal",
  // Common Hindi/Hinglish/Telugu filler words
  "kya", "main", "aaj", "kal", "kha", "sakta", "sakti", "hoon", "hu", "pi",
  "ya", "mera", "mere", "liye", "kaun", "sa", "behtar", "hai", "kitna",
  "nenu", "ivvala", "repu", "thinocha", "thinavacha", "thagavacha", "leda",
  "naaku", "edi", "manchidi", "pandu", "neellu",
  "क्या", "मैं", "आज", "कल", "खा", "सकता", "सकती", "हूँ", "पी", "या",
  "मेरे", "लिए", "कौन", "सा", "बेहतर", "है", "कितना", "मुझे", "में",
  "నేను", "ఈవేళ", "రేపు", "తినొచ్చా", "త్రాగవచ్చా", "తాగవచ్చా", "లేదా", "నాకు", "ఏది", "మంచిది", "పండు"
]);

/**
 * Fuzzy-search the food database for a query string.
 * Returns deduplicated FoodEntry results ordered by relevance.
 */
export function matchFood(query: string): FoodEntry[] {
  const scored = matchFoodWithScores(query);
  return scored.map((s) => s.food);
}

export interface ScoredMatch {
  food: FoodEntry;
  score: number; // 0 = exact, higher = weaker match
  matchedTerm: string;
}

export function matchFoodWithScores(query: string): ScoredMatch[] {
  const norm = normalizeText(query);
  if (!norm || norm.length < 2) return [];

  const items = getItems();
  const seen = new Map<string, ScoredMatch>();

  // 1. Exact matches first
  for (const item of items) {
    if (item.normalized === norm) {
      const food = getFoodById(item.id);
      if (food && !seen.has(food.id)) {
        seen.set(food.id, { food, score: 0, matchedTerm: item.text });
      }
    }
  }
  if (seen.size > 0) return Array.from(seen.values());

  // 2. Fuse fuzzy search
  const results = getIndex().search(norm);
  for (const r of results) {
    const score = r.score ?? 0.5;
    // Reject weak matches when token lengths differ wildly
    const lenRatio =
      Math.min(norm.length, r.item.normalized.length) /
      Math.max(norm.length, r.item.normalized.length);
    if (lenRatio < 0.5 && !r.item.normalized.includes(norm)) continue;

    // Also verify edit distance for short tokens
    const dist = editDistance(norm, r.item.normalized);
    const maxAllowedDist = Math.max(1, Math.floor(r.item.normalized.length * 0.35));
    if (dist > maxAllowedDist && !r.item.normalized.includes(norm) && !norm.includes(r.item.normalized)) {
      continue;
    }

    const food = getFoodById(r.item.id);
    if (food) {
      const existing = seen.get(food.id);
      if (!existing || score < existing.score) {
        seen.set(food.id, { food, score, matchedTerm: r.item.text });
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.score - b.score);
}

/**
 * Extract individual food items from a free-text utterance (handles multi-word foods,
 * code-switching, category queries like "which dal", and uncertain matches).
 */
export function extractFoodItems(text: string): FoodEntry[] {
  return analyzeFoodQuery(text).foods;
}

export function analyzeFoodQuery(text: string): MatchAnalysis {
  const norm = normalizeText(text);
  if (!norm) return { foods: [] };

  // Special category check: "which dal" / generic dal question
  const mentionsDalWord =
    /\b(dal|daal|pappu|paruppu|bele)\b/.test(norm) ||
    /दाल|పప్పు|பருப்பு|ಬೇಳೆ|ডাল|डाळ/.test(norm);
  const specificDalMatched = ["toor", "arhar", "kandi", "tuvar", "moong", "mung", "pesara", "masoor", "masur", "chana", "senaga", "mixed", "toor_dal", "moong_dal", "masoor_dal", "chana_dal"]
    .some((k) => norm.includes(k));
  if (mentionsDalWord && !specificDalMatched) {
    const dalIds = ["moong_dal", "masoor_dal", "toor_dal", "chana_dal"];
    const dalFoods = dalIds.map((id) => getFoodById(id)).filter((f): f is FoodEntry => Boolean(f));
    return { foods: dalFoods, isDalQuery: true };
  }

  // Special check: coffee + sugar ("Should I add sugar to my coffee?")
  const hasCoffee = /\b(coffee|kaapi|kapi)\b/.test(norm) || /कॉफी|కాఫీ|காபி/.test(norm);
  const hasSugar = /\b(sugar|cheeni|chini|shakkar|panchadara|chakkera)\b/.test(norm) || /चीनी|शक्कर|పంచదార|చక్కెర|சர்க்கரை/.test(norm);
  if (hasCoffee && hasSugar) {
    const withSugar = getFoodById("coffee_with_sugar");
    const noSugar = getFoodById("coffee_no_sugar");
    const list = [withSugar, noSugar].filter((f): f is FoodEntry => Boolean(f));
    return { foods: list, isCoffeeSugarQuery: true };
  }

  // Extract n-grams (3-grams, 2-grams, then 1-grams) so multi-word dishes like "coconut water",
  // "mamidi pandu", "gulab jamun", "kobbari neellu", "brown rice" match as a unit first.
  const rawTokens = norm.split(" ").filter((t) => t.length >= 2);
  const tokens = rawTokens.filter((t) => !STOP_WORDS.has(t));
  const consumed = new Set<number>();
  const highConf: ScoredMatch[] = [];
  const uncertainPool: ScoredMatch[] = [];
  const seenFoodIds = new Set<string>();

  // 1. Try 3-grams and 2-grams on rawTokens (skipping pure stop-word ngrams)
  for (const n of [3, 2]) {
    for (let i = 0; i <= rawTokens.length - n; i++) {
      if (Array.from({ length: n }, (_, k) => consumed.has(i + k)).some(Boolean)) continue;
      const slice = rawTokens.slice(i, i + n);
      if (slice.every((w) => STOP_WORDS.has(w))) continue;
      const phrase = slice.join(" ");
      const matches = matchFoodWithScores(phrase);
      if (matches.length > 0 && matches[0].score <= 0.12) {
        const best = matches[0];
        if (!seenFoodIds.has(best.food.id)) {
          seenFoodIds.add(best.food.id);
          highConf.push(best);
        }
        for (let k = 0; k < n; k++) consumed.add(i + k);
      }
    }
  }

  // 2. Try single non-stopword tokens
  for (let i = 0; i < rawTokens.length; i++) {
    if (consumed.has(i)) continue;
    const tok = rawTokens[i];
    if (STOP_WORDS.has(tok) || tok.length < 3) continue;
    const matches = matchFoodWithScores(tok);
    if (matches.length === 0) continue;

    const best = matches[0];
    // Exact or very strong match
    if (best.score <= 0.16) {
      if (!seenFoodIds.has(best.food.id)) {
        seenFoodIds.add(best.food.id);
        highConf.push(best);
      }
    } else if (best.score <= 0.34) {
      // Fuzzy / uncertain match — keep candidates for confirmation
      for (const m of matches.slice(0, 2)) {
        if (!seenFoodIds.has(m.food.id)) {
          seenFoodIds.add(m.food.id);
          uncertainPool.push(m);
        }
      }
    }
  }

  if (highConf.length > 0) {
    return { foods: highConf.map((m) => m.food) };
  }

  if (uncertainPool.length >= 2) {
    return {
      foods: [uncertainPool[0].food],
      uncertainCandidates: [uncertainPool[0].food, uncertainPool[1].food],
    };
  }

  if (uncertainPool.length === 1) {
    // Find a close sibling in same category for confirmation if score is borderline
    const top = uncertainPool[0];
    if (top.score > 0.22) {
      const sibling = foods.find(
        (f) => f.id !== top.food.id && f.category === top.food.category
      );
      if (sibling) {
        return {
          foods: [top.food],
          uncertainCandidates: [top.food, sibling],
        };
      }
    }
    return { foods: [top.food] };
  }

  // Fallback on full cleaned phrase if single-token loop found nothing
  if (tokens.length > 0) {
    const full = matchFoodWithScores(tokens.join(" "));
    if (full.length > 0 && full[0].score <= 0.22) {
      return { foods: [full[0].food] };
    }
  }

  return { foods: [] };
}
