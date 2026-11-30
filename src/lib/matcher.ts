import { foods, FoodEntry, getFoodById } from "./foodDb";

interface SearchItem {
  id: string;
  text: string;
  normalized: string;
  tokens: string[];
}

export interface MatchAnalysis {
  foods: FoodEntry[];
  matchedTerms: Record<string, string>;
  uncertainCandidates?: [FoodEntry, FoodEntry];
  isDalQuery?: boolean;
  isCoffeeSugarQuery?: boolean;
}

/**
 * Normalize text across Latin and Telugu scripts:
 * - Unicode NFKC + strip combining diacritics on Latin chars (preserves Telugu matras)
 * - Lowercase and strip punctuation
 */
export function normalizeText(input: string): string {
  const nfd = input.normalize("NFD").toLowerCase();
  const stripped = nfd.replace(/([a-z])\p{Mn}+/gu, "$1").normalize("NFKC");
  return stripped
    .replace(/[?.,!'"():;।॥\-–—/\\|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Classic Levenshtein edit distance.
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

/**
 * Allowed edit distance by token length:
 * - 0 for length <= 3 (exact match only)
 * - 1 for length 4-6
 * - 2 for length 7+
 */
function maxAllowedDistance(tokenLen: number): number {
  if (tokenLen <= 3) return 0;
  if (tokenLen <= 6) return 1;
  return 2;
}

let _items: SearchItem[] | null = null;

function getItems(): SearchItem[] {
  if (_items) return _items;
  const items: SearchItem[] = [];
  for (const f of foods) {
    // Index English, Telugu, and romanized forms cleanly
    for (const key of ["en", "te"] as const) {
      const n = f.names[key];
      if (!n) continue;
      // Split slash variants like "Chapati / Roti" into separate entries
      for (const part of n.split("/")) {
        const norm = normalizeText(part);
        if (norm) {
          items.push({ id: f.id, text: part.trim(), normalized: norm, tokens: norm.split(" ") });
        }
      }
    }
    for (const r of f.romanized) {
      const norm = normalizeText(r);
      if (norm) {
        items.push({ id: f.id, text: r, normalized: norm, tokens: norm.split(" ") });
      }
    }
  }
  _items = items;
  return items;
}

/**
 * Stopwords / function words in English and Telugu (romanized + script)
 * removed BEFORE food matching so conversational words never produce false positives.
 */
export const STOP_WORDS = new Set([
  // English
  "can", "i", "eat", "drink", "today", "tomorrow", "yesterday", "have", "had",
  "should", "add", "to", "my", "me", "your", "and", "how", "much", "many",
  "are", "you", "is", "was", "were", "better", "best", "for", "which", "or",
  "the", "a", "an", "in", "on", "of", "with", "without", "what", "about",
  "small", "medium", "large", "half", "slice", "katori", "cup", "one", "two",
  "three", "four", "please", "tell", "give", "good", "bad", "safe", "ok",
  "okay", "will", "it", "this", "that", "hi", "hello", "hey", "thanks",
  "thank", "namaste", "breakfast", "lunch", "dinner", "snack", "morning",
  "evening", "night",
  // Romanized Telugu
  "nenu", "naaku", "naku", "naa", "meeru", "meeku", "mee", "nuvvu", "neeku",
  "ela", "elaga", "unnav", "unnaav", "unnaru", "unnara", "vunnav", "bagunnava",
  "bagunnara", "bagunnanu", "baagunnanu", "ivvala", "ivaala", "eeroju", "eroju",
  "repu", "ninna", "thinocha", "tinocha", "tinavacha", "thinavacha", "tinava",
  "thinava", "thinnava", "tinna", "thinna", "thinnanu", "tinnanu", "thagocha",
  "tagocha", "thagavacha", "tagavacha", "leda", "ledha", "na", "manchidi",
  "manchidha", "cheppu", "cheppandi", "chepandi", "entha", "em", "emi", "emiti",
  "ekkuva", "takkuva", "thakkuva", "undi", "undhi", "ledu", "ledhu", "kavali",
  "kavala", "vaddu", "dhanyavadalu", "namaskaram", "pandu", "edi", "yedhi",
  "mari", "kani", "kaani", "konchem", "chala", "oka", "rendu",
  // Telugu script
  "నేను", "నాకు", "నా", "మీరు", "మీకు", "మీ", "ఎలా", "ఉన్నావు", "ఉన్నారు",
  "బాగున్నావా", "బాగున్నాను", "ఈవేళ", "ఈరోజు", "రేపు", "తినొచ్చా", "తినవచ్చా",
  "తిన్నాను", "తాగొచ్చా", "త్రాగవచ్చా", "తాగవచ్చా", "లేదా", "ఏది", "మంచిది",
  "చెప్పండి", "ఎంత", "ఏం", "ధన్యవాదాలు", "నమస్కారం", "థాంక్స్", "పండు",
]);

export function stripStopWords(tokens: string[]): string[] {
  return tokens.filter((t) => t.length > 0 && !STOP_WORDS.has(t));
}

export interface ScoredMatch {
  food: FoodEntry;
  score: number; // 0 = exact, >0 = edit-distance normalized
  distance: number;
  matchedTerm: string;
}

/**
 * Whole-token / whole-phrase food matcher with strict edit-distance bounds.
 */
export function matchFoodWithScores(query: string): ScoredMatch[] {
  const norm = normalizeText(query);
  if (!norm || norm.length < 2) return [];

  const items = getItems();
  const seen = new Map<string, ScoredMatch>();

  // 1. Exact whole-phrase match
  for (const item of items) {
    if (item.normalized === norm) {
      const food = getFoodById(item.id);
      if (food && !seen.has(food.id)) {
        seen.set(food.id, { food, score: 0, distance: 0, matchedTerm: item.text });
      }
    }
  }
  if (seen.size > 0) return Array.from(seen.values());

  // 2. Fuzzy whole-token / whole-phrase match ONLY for length >= 4
  if (norm.length < 4) return [];

  const maxDist = maxAllowedDistance(norm.length);
  for (const item of items) {
    // Only compare against phrases/tokens of comparable length
    if (Math.abs(item.normalized.length - norm.length) > maxDist) continue;
    const dist = editDistance(norm, item.normalized);
    if (dist <= maxDist) {
      const score = dist / Math.max(norm.length, item.normalized.length);
      const food = getFoodById(item.id);
      if (food) {
        const existing = seen.get(food.id);
        if (!existing || dist < existing.distance || score < existing.score) {
          seen.set(food.id, { food, score, distance: dist, matchedTerm: item.text });
        }
      }
    }
  }

  return Array.from(seen.values()).sort((a, b) => a.distance - b.distance || a.score - b.score);
}

export function matchFood(query: string): FoodEntry[] {
  return matchFoodWithScores(query).map((s) => s.food);
}

export function extractFoodItems(text: string): FoodEntry[] {
  return analyzeFoodQuery(text).foods;
}

export function analyzeFoodQuery(text: string): MatchAnalysis {
  const norm = normalizeText(text);
  if (!norm) return { foods: [], matchedTerms: {} };

  // Special category check: "which dal" / generic dal question
  const mentionsDalWord =
    /\b(dal|daal|pappu)\b/.test(norm) || /పప్పు/.test(norm);
  const specificDalMatched = [
    "toor", "arhar", "kandi", "tuvar", "moong", "mung", "pesara",
    "masoor", "masur", "chana", "senaga", "mixed",
  ].some((k) => norm.includes(k));
  if (mentionsDalWord && !specificDalMatched) {
    const dalIds = ["moong_dal", "masoor_dal", "toor_dal", "chana_dal"];
    const dalFoods = dalIds
      .map((id) => getFoodById(id))
      .filter((f): f is FoodEntry => Boolean(f));
    return { foods: dalFoods, matchedTerms: {}, isDalQuery: true };
  }

  // Special check: coffee + sugar
  const hasCoffee = /\b(coffee|kaapi|kapi)\b/.test(norm) || /కాఫీ/.test(norm);
  const hasSugar =
    /\b(sugar|panchadara|chakkera|cheeni)\b/.test(norm) || /పంచదార|చక్కెర/.test(norm);
  if (hasCoffee && hasSugar) {
    const withSugar = getFoodById("coffee_with_sugar");
    const noSugar = getFoodById("coffee_no_sugar");
    const list = [withSugar, noSugar].filter((f): f is FoodEntry => Boolean(f));
    return { foods: list, matchedTerms: {}, isCoffeeSugarQuery: true };
  }

  const rawTokens = norm.split(" ").filter(Boolean);
  const consumed = new Set<number>();
  const highConf: ScoredMatch[] = [];
  const uncertainPool: ScoredMatch[] = [];
  const matchedTerms: Record<string, string> = {};
  const seenFoodIds = new Set<string>();

  // 1. Try 3-grams and 2-grams for multi-word foods ("coconut water", "mamidi pandu", "gulab jamun")
  for (const n of [3, 2]) {
    for (let i = 0; i <= rawTokens.length - n; i++) {
      if (Array.from({ length: n }, (_, k) => consumed.has(i + k)).some(Boolean)) continue;
      const slice = rawTokens.slice(i, i + n);
      if (slice.every((w) => STOP_WORDS.has(w))) continue;
      const phrase = slice.join(" ");
      const matches = matchFoodWithScores(phrase);
      if (matches.length > 0 && matches[0].distance <= 1) {
        const best = matches[0];
        if (!seenFoodIds.has(best.food.id)) {
          seenFoodIds.add(best.food.id);
          highConf.push(best);
          matchedTerms[best.food.id] = slice.join(" ");
        }
        for (let k = 0; k < n; k++) consumed.add(i + k);
      }
    }
  }

  // 2. Try remaining whole tokens after removing stopwords
  for (let i = 0; i < rawTokens.length; i++) {
    if (consumed.has(i)) continue;
    const tok = rawTokens[i];
    if (STOP_WORDS.has(tok) || tok.length < 3) continue;

    const matches = matchFoodWithScores(tok);
    if (matches.length === 0) continue;

    const best = matches[0];
    if (best.distance === 0) {
      if (!seenFoodIds.has(best.food.id)) {
        seenFoodIds.add(best.food.id);
        highConf.push(best);
        matchedTerms[best.food.id] = tok;
      }
    } else if (tok.length >= 4 && best.distance <= maxAllowedDistance(tok.length)) {
      // Fuzzy match (edit distance 1 or 2): if there are 2 close candidates or distance > 1, ask confirmation
      for (const m of matches.slice(0, 2)) {
        if (!seenFoodIds.has(m.food.id)) {
          seenFoodIds.add(m.food.id);
          uncertainPool.push(m);
          matchedTerms[m.food.id] = tok;
        }
      }
    }
  }

  if (highConf.length > 0) {
    return { foods: highConf.map((m) => m.food), matchedTerms };
  }

  if (uncertainPool.length >= 2) {
    return {
      foods: [uncertainPool[0].food],
      matchedTerms,
      uncertainCandidates: [uncertainPool[0].food, uncertainPool[1].food],
    };
  }

  if (uncertainPool.length === 1) {
    const top = uncertainPool[0];
    if (top.distance === 1 && top.score <= 0.15) {
      return { foods: [top.food], matchedTerms };
    }
    const sibling = foods.find(
      (f) => f.id !== top.food.id && f.category === top.food.category
    );
    if (sibling) {
      return {
        foods: [top.food],
        matchedTerms,
        uncertainCandidates: [top.food, sibling],
      };
    }
    return { foods: [top.food], matchedTerms };
  }

  return { foods: [], matchedTerms: {} };
}
