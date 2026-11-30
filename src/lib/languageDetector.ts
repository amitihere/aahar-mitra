export type DetectedScriptLang = "te" | "te-rom" | "en";

export interface LanguageDetectionResult {
  lang: DetectedScriptLang;
  confidence: number;
  teScore: number;
  enScore: number;
}

/**
 * 170+ common romanized Telugu (Tanglish) words: pronouns, verbs, question words,
 * greetings, everyday foods, and health/diet terms.
 */
export const TELUGU_ROMANIZED_LEXICON = new Set<string>([
  // Pronouns & people
  "nenu", "naaku", "naku", "naa", "na", "meeru", "meeku", "mee", "nuvvu", "neeku",
  "nee", "memu", "maaku", "vaaru", "vaallu", "idi", "adi", "ivi", "avi", "garu",
  "amma", "nanna", "thata", "bamma", "akka", "anna",
  // Greetings & conversation
  "ela", "elaga", "unnav", "unnaav", "unnaru", "unnara", "unnavu", "vunnav",
  "vunnaru", "bagunnava", "bagunnara", "bagunnanu", "baagunnanu", "bagundi",
  "baagundi", "namaskaram", "dhanyavadalu", "dhanyavaadalu", "cheppu", "cheppandi",
  "chepandi", "cheppava", "vinu", "vinandi", "avunu", "avuna", "kadu", "kaadu",
  "ledu", "ledhu", "undi", "undhi", "unnayi", "kavali", "kaavali", "kavala",
  "kaavala", "vaddu", "vaddhu", "parvaledu", "chalu", "chaalu",
  // Time & quantity
  "ivvala", "ivaala", "eeroju", "eroju", "repu", "ninna", "roju", "rojoo",
  "udayam", "madhyahnam", "sayantram", "ratri", "raatri", "ippudu", "taruvatha",
  "mundu", "entha", "ennallu", "enni", "ekkuva", "takkuva", "thakkuva", "chala",
  "chaala", "konchem", "koncham", "oka", "rendu", "moodu", "nalugu", "aidu",
  "chinna", "pedda", "madyastha", "mukka", "ganta", "nimishalu",
  // Question & connector words
  "em", "emi", "emiti", "ento", "enduku", "ekkada", "eppudu", "evaru", "edi",
  "yedhi", "leda", "ledha", "mari", "mariyu", "kani", "kaani", "ante", "antey",
  "lo", "ki", "tho", "nundi", "kosam", "gurinchi", "kante", "batti",
  // Eating, drinking & diet verbs
  "tinocha", "thinocha", "tinavacha", "thinavacha", "tinacha", "thinacha",
  "tinala", "thinala", "tinava", "thinava", "thinnava", "tinna", "thinna",
  "thinnanu", "tinnanu", "thinali", "tinali", "tagocha", "thagocha",
  "thagavacha", "tagavacha", "thagala", "thagina", "taganu", "thaganu",
  "thinalanukuntunnaru", "thinalanukuntunnanu", "bhojanam", "tiffin", "vanta",
  // Telugu food names
  "annam", "pappu", "perugu", "majjiga", "mamidi", "mamidipandu", "pandu",
  "aratipandu", "arati", "boppai", "jama", "jaama", "kobbari", "neellu",
  "nillu", "panchadara", "chakkera", "bellam", "paalu", "neyyi", "nune",
  "uppu", "karam", "pasupu", "chintapandu", "nimmakaya", "usirikaya",
  "kandi", "kandipappu", "pesara", "pesarapappu", "senaga", "senagapappu",
  "minapa", "palakoora", "bendakaya", "kakarakaya", "bangaladumpa", "ullipaya",
  "koora", "pulusu", "charu", "pachadi", "appadam", "pesarattu", "pulihora",
  "pongal", "guddu", "kodi", "chepa", "mamsam", "palli", "pallilu",
  "verusenaga", "badam", "jeedipappu", "biyyam", "godhuma", "ragi", "rava",
  // Health & activity terms
  "manchidi", "manchidha", "manchida", "arogyam", "aahaaram", "baruvu",
  "nadaka", "nadichanu", "vyayamam", "mandu", "mandulu", "noppiga", "noppi",
  "gunde", "maikam", "kallu", "thala", "potta", "neerasam", "madhumeham",
]);

const TELUGU_SUFFIX_RX =
  /(?:ocha|avacha|unnav|unnaru|unnara|undi|undhi|andi|aali|anu|amu|aru|ledu|kaadu|kadu|pandu|koora|pappu|neellu|pindi|pachadi)$/;

const ENGLISH_COMMON_WORDS = new Set<string>([
  "i", "you", "he", "she", "it", "we", "they", "my", "your", "me", "the", "a",
  "an", "is", "am", "are", "was", "were", "be", "can", "could", "should",
  "would", "will", "do", "does", "did", "have", "has", "had", "eat", "drink",
  "today", "tomorrow", "yesterday", "now", "how", "much", "many", "what",
  "which", "who", "when", "where", "why", "or", "and", "but", "if", "for",
  "to", "of", "in", "on", "with", "without", "about", "better", "best", "good",
  "bad", "safe", "ok", "okay", "hi", "hello", "hey", "thanks", "thank", "please",
  "morning", "lunch", "dinner", "breakfast", "snack", "walk", "walked",
  "minutes", "sugar", "blood", "pressure", "weight", "pain", "chest", "dizzy",
  "add", "give", "tell", "small", "medium", "large", "half", "one", "two",
]);

/**
 * Detect whether a user message is Telugu script ("te"),
 * romanized Telugu / Tanglish ("te-rom"), or English ("en").
 */
export function detectLanguage(
  text: string,
  prevLang: "en" | "te" = "en",
  settingsLang: "en" | "te" = "en"
): LanguageDetectionResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      lang: prevLang === "te" ? "te" : settingsLang,
      confidence: 0.5,
      teScore: 0,
      enScore: 0,
    };
  }

  // 1. Telugu Unicode range U+0C00–U+0C7F
  if (/[\u0C00-\u0C7F]/.test(trimmed)) {
    return { lang: "te", confidence: 0.98, teScore: 1, enScore: 0 };
  }

  const tokens = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return {
      lang: prevLang === "te" ? "te" : settingsLang,
      confidence: 0.5,
      teScore: 0,
      enScore: 0,
    };
  }

  let teHits = 0;
  let enHits = 0;

  for (const tok of tokens) {
    const isTe =
      TELUGU_ROMANIZED_LEXICON.has(tok) ||
      (tok.length >= 5 && TELUGU_SUFFIX_RX.test(tok));
    const isEn = ENGLISH_COMMON_WORDS.has(tok);

    if (isTe) teHits += 1;
    if (isEn && !isTe) enHits += 1;
  }

  const teScore = teHits / tokens.length;
  const enScore = enHits / tokens.length;

  // Mixed or romanized Telugu: threshold >= 0.3
  if (teScore >= 0.3 && teScore >= enScore) {
    return {
      lang: "te-rom",
      confidence: Math.min(0.95, 0.6 + teScore * 0.35),
      teScore,
      enScore,
    };
  }

  // Tie-breaker when both scores are equal and > 0
  if (teHits > 0 && teScore === enScore) {
    const tieLang = prevLang === "te" || settingsLang === "te" ? "te-rom" : "en";
    return { lang: tieLang, confidence: 0.55, teScore, enScore };
  }

  if (teHits === 0 && enHits === 0) {
    const fallbackLang = prevLang === "te" || settingsLang === "te" ? "te" : "en";
    return { lang: fallbackLang, confidence: 0.5, teScore, enScore };
  }

  return {
    lang: "en",
    confidence: enScore > 0 ? Math.min(0.95, 0.65 + enScore * 0.3) : 0.6,
    teScore,
    enScore,
  };
}

const HINDI_ROMANIZED_HINTS = new Set<string>([
  "mujhe", "mera", "meri", "kya", "main", "mein", "hoon", "hai", "hain",
  "sakta", "sakti", "khana", "kha", "karu", "karoon", "nahi", "nahin",
  "chahiye", "kitna", "kitni", "subah", "raat", "dopahar", "aur", "par",
]);

/**
 * Detect the best BCP-47 tag across supported Indian languages for TTS/STT:
 * Telugu (te-IN), Hindi (hi-IN), Tamil (ta-IN), Kannada (kn-IN),
 * Bengali (bn-IN), Marathi (mr-IN), or Indian English (en-IN).
 */
export function detectIndicBcp47(text: string, fallbackBcp47 = "en-IN"): string {
  const s = text.trim();
  if (!s) return fallbackBcp47;
  if (/[\u0C00-\u0C7F]/.test(s)) return "te-IN"; // Telugu
  if (/[\u0B80-\u0BFF]/.test(s)) return "ta-IN"; // Tamil
  if (/[\u0C80-\u0CFF]/.test(s)) return "kn-IN"; // Kannada
  if (/[\u0980-\u09FF]/.test(s)) return "bn-IN"; // Bengali
  if (/[\u0900-\u097F]/.test(s)) {
    // Devanagari: distinguish common Marathi markers from Hindi
    if (/(आहे|नाही|माझं|मला|काय|जेवण|खाऊ)/.test(s)) return "mr-IN";
    return "hi-IN";
  }
  const tokens = s.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
  let hiHits = 0;
  for (const tok of tokens) {
    if (HINDI_ROMANIZED_HINTS.has(tok)) hiHits++;
  }
  if (hiHits >= 2 || (tokens.length > 0 && hiHits / tokens.length >= 0.3)) {
    return "hi-IN";
  }
  if (detectLanguage(s, "en", "en").lang === "te-rom") {
    return "te-IN";
  }
  return fallbackBcp47;
}
