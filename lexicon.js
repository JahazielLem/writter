export const spanishExtras = [
  "autoengaño",
  "autoengaños",
  "autoengañar",
  "autoengañarse",
];
export const normalizeWord = (word) =>
  word.normalize("NFC").replaceAll("’", "'").toLowerCase();
export const unaccent = (word) =>
  normalizeWord(word).normalize("NFD").replace(/\p{M}/gu, "");
export function matchCase(source, word) {
  if (source === source.toUpperCase()) return word.toUpperCase();
  return source[0] === source[0].toUpperCase()
    ? word[0].toUpperCase() + word.slice(1)
    : word;
}
export function indexWords(words) {
  const accepted = new Set(),
    variants = new Map();
  for (const word of words) {
    const key = normalizeWord(word);
    if (!key || accepted.has(key)) continue;
    accepted.add(key);
    const base = unaccent(key);
    if (!variants.has(base)) variants.set(base, []);
    variants.get(base).push(word);
  }
  return {
    accepts: (w) => accepted.has(normalizeWord(w)),
    suggest: (w) =>
      (variants.get(unaccent(w)) || []).map((x) => matchCase(w, x)),
  };
}
// Index accented lemmas once. Check inflected forms against the active dictionary.
export function withVariants(dictionary, code, dic) {
  if (code !== "es") return dictionary;
  const extra = indexWords(spanishExtras);
  const accents = indexWords(
    dic
      .split(/\r?\n/)
      .map((line) => line.split(/[\/\s]/)[0])
      .filter((w) => /[ñáéíóúü]/i.test(w)),
  );
  const valid = (w) => extra.accepts(w) || dictionary.testSpelling(w);
  return {
    testSpelling: valid,
    getSpellingSuggestions(word) {
      const variants = new Set([
        ...extra.suggest(word),
        ...accents.suggest(word),
      ]);
      const changes = { n: "ñ", a: "á", e: "é", i: "í", o: "ó", u: "úü" };
      for (let i = 0; i < word.length; i++) {
        for (const c of changes[word[i].toLowerCase()] || "") {
          const guess =
            word.slice(0, i) + matchCase(word[i], c) + word.slice(i + 1);
          if (valid(guess)) variants.add(guess);
        }
      }
      return [...variants, ...dictionary.getSpellingSuggestions(word)];
    },
  };
}
