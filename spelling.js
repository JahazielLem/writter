import { withVariants } from "./lexicon.js";
import {
  createHunspellFromStrings,
  getWasmModule,
} from "./hunspell/dist/Hunspell.js";
const loaded = new Map();
let ready;
async function dictionary(code) {
  if (!["es", "en", "fr", "de", "it", "pt"].includes(code))
    throw Error("Unknown language");
  if (!loaded.has(code)) {
    const fetchText = async (ext) => {
      const res = await fetch("./dictionaries/" + code + "." + ext);
      if (!res.ok) throw Error("Dictionary unavailable");
      return res.text();
    };
    loaded.set(
      code,
      Promise.all([fetchText("aff"), fetchText("dic")])
        .then(async ([aff, dic]) =>
          withVariants(await createHunspellFromStrings(aff, dic), code, dic),
        )
        .catch((e) => {
          loaded.delete(code);
          throw e;
        }),
    );
  }
  return loaded.get(code);
}
self.onmessage = async ({ data: { id, path, data } }) => {
  try {
    await (ready ??= getWasmModule());
    const checks = await Promise.all(data.languages.map(dictionary));
    let value;
    if (path === "spell")
      value = data.words
        .filter((w) => !checks.some((c) => c.testSpelling(w)))
        .slice(0, data.live ? 1000 : 30);
    else {
      const lists = checks.map((c) =>
        data.word.length > 24 ? [] : c.getSpellingSuggestions(data.word),
      );
      value = [
        ...new Set(
          Array.from({ length: 8 }, (_, i) => lists.map((a) => a[i]))
            .flat()
            .filter(Boolean),
        ),
      ].slice(0, 12);
    }
    self.postMessage({ id, value });
  } catch {
    self.postMessage({
      id,
      error: "Open this language online once to download its dictionary.",
    });
  }
};
