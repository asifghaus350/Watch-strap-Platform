const { escapeRegex } = require("./regex");

/**
 * Search words (C39): what the shop search and the suggestions do with what
 * the customer typed.
 *
 * - Words are matched in any order, each at the start of a word, so "tan"
 *   finds "Classic Tan" but not "Titanium".
 * - A plural finds the singular: "straps" → "strap", "watches" → "watch".
 * - A word that matches nothing can be corrected to the closest known word
 *   ("lether" → "leather"), for "Did you mean".
 */
const MAX_WORDS = 6;

/** "Tan  Leather straps" → ["tan", "leather", "straps"] (lowercased, accents kept, at most 6). */
const searchWords = (query) =>
  String(query || "")
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean)
    .slice(0, MAX_WORDS);

/** A simple English stem: plural endings off ("boxes" → "box", "straps" → "strap"), nothing else. */
const stem = (word) => {
  if (word.length > 4 && /(ss|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
};

/**
 * Matches the word (stemmed) at the start of a word, ignoring case. Plain
 * ASCII classes, so MongoDB runs the same pattern in a query.
 */
const wordPattern = (word) => new RegExp(`(?:^|[^a-z0-9])${escapeRegex(stem(word))}`, "i");

/** A name that starts with the word (stemmed). */
const startPattern = (word) => new RegExp(`^${escapeRegex(stem(word))}`, "i");

/** The whole query as typed, anywhere (the exact-phrase bonus). */
const phrasePattern = (query) => new RegExp(escapeRegex(String(query).trim().replace(/\s+/g, " ")), "i");

/** Damerau-Levenshtein distance (with adjacent swaps), stopping early above `max`. */
const distance = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = [];
  for (let i = 0; i <= a.length; i += 1) {
    rows[i] = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      if (i === 0) {
        rows[i][j] = j;
        continue;
      }
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, rows[i - 2][j - 2] + 1);
      rows[i][j] = value;
      best = Math.min(best, value);
    }
    if (i > 0 && best > max) return max + 1;
  }
  return rows[a.length][b.length];
};

/** How far off a word may be: none for 1-3 letters, one typo for 4-6, two for longer. */
const allowedTypos = (word) => (word.length <= 3 ? 0 : word.length <= 6 ? 1 : 2);

/** "lether" → "leather" from a list of known words, or null when nothing is close. */
const closestTerm = (word, vocabulary) => {
  const max = allowedTypos(word);
  if (!max) return null;
  let best = null;
  let bestDistance = max + 1;
  for (const term of vocabulary) {
    if (term === word) return null;
    const d = distance(word, term, max);
    if (d < bestDistance) {
      best = term;
      bestDistance = d;
    }
  }
  return best;
};

/** Every word of some names, lowercased and unique: the vocabulary for corrections. */
const vocabularyOf = (names) => new Set(names.flatMap((name) => searchWords(name)).filter((word) => word.length > 2 && !/^\d/.test(word)));

/**
 * The query with each unknown word replaced by the closest known one, or
 * null when no word could be corrected.
 */
const correctQuery = (query, vocabulary) => {
  let changed = false;
  const words = searchWords(query).map((word) => {
    if (vocabulary.has(word) || vocabulary.has(stem(word))) return word;
    const better = closestTerm(word, vocabulary);
    if (better) changed = true;
    return better || word;
  });
  return changed ? words.join(" ") : null;
};

module.exports = { MAX_WORDS, searchWords, stem, wordPattern, startPattern, phrasePattern, distance, closestTerm, vocabularyOf, correctQuery };
