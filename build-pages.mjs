import { build } from "esbuild";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, basename, join } from "node:path";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const dest = "pages",
  files = new Map();
const add = (path, data) => files.set(path, data);
const copy = (path, source = path) => add(path, readFileSync(source));
const read = (path) => readFileSync(path, "utf8");
const built = await build({
  loader: { ".md": "text" },
  entryPoints: ["app.js"],
  bundle: true,
  minify: true,
  define: { LOCAL_ONLY: "true" },
  write: false,
  legalComments: "eof",
  metafile: true,
});
const code = built.outputFiles[0].text;
for (const pattern of [
  "Claude",
  "Codex",
  "Ollama",
  "/chat",
  "Share this writing with MCP",
  "AI provider",
  "/models",
])
  if (code.includes(pattern))
    throw Error("Unexpected private or AI reference: " + pattern);
add("app.js", code);
add(
  "index.html",
  read("public/index.html")
    .replaceAll('"/style.css"', '"./style.css"')
    .replaceAll('"/app.js"', '"./app.js"')
    .replace(
      '<meta charset="utf-8" />',
      "<meta charset=\"utf-8\" /><meta name=\"theme-color\" content=\"#292823\"><meta name=\"referrer\" content=\"no-referrer\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'\">",
    ),
);
add(
  "style.css",
  read("public/style.css").replace(
    /url\(\/(node_modules\/[^)]+\.woff2)\)/g,
    (_, src) => {
      const path = "fonts/" + basename(src);
      copy(path, src);
      return "url(./" + path + ")";
    },
  ),
);
copy("spelling.js");
copy("lexicon.js");
for (const path of [
  "dist/Hunspell.js",
  "dist/Utilities.js",
  "dist/WasmMemoryManager.js",
  "dist/Utf8.js",
  "wasm/hunspell.js",
  "wasm/hunspell.wasm",
])
  copy("hunspell/" + path, "node_modules/hunspell-wasm/" + path);
for (const lang of ["es", "en", "it", "fr", "pt", "de"]) {
  const base = "node_modules/dictionary-" + lang;
  for (const type of ["dic", "aff"])
    copy("dictionaries/" + lang + "." + type, base + "/index." + type);
  copy("licenses/" + lang + ".txt", base + "/license");
}
const packages = new Set([
  "@fontsource/lora",
  "@fontsource/cormorant-garamond",
  "@fontsource-variable/work-sans",
  "hunspell-wasm",
]);
for (const src of Object.keys(built.metafile.inputs)) {
  const match = src.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/);
  if (match) packages.add(match[1]);
}
for (const name of packages) {
  const base = "node_modules/" + name;
  for (const license of readdirSync(base).filter((file) =>
    /^(license|copying)(\..+)?$/i.test(file),
  ))
    copy(
      "licenses/" + name.replace("/", "-") + "-" + license + ".txt",
      base + "/" + license,
    );
}
add(".nojekyll", "");
const assets = [...files.keys()].filter(
  (x) => !x.startsWith("licenses/") && !x.startsWith("."),
);
const hash = createHash("sha256");
for (const path of assets) hash.update(path).update(files.get(path));
const sw = read("sw-source.js");
add(
  "sw.js",
  'const VERSION="' +
    hash.update(sw).digest("hex").slice(0, 14) +
    '",ASSETS=' +
    JSON.stringify(assets) +
    ";\n" +
    sw,
);
add("README.md", read("pages-readme.md"));
// Refuse to include anything unexpected, even a stray local file.
if (existsSync(dest))
  for (const name of readdirSync(dest, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (name.isDirectory()) continue;
    const path = join(name.parentPath, name.name)
      .replaceAll("\\", "/")
      .slice(dest.length + 1);
    if (!files.has(path) || name.isSymbolicLink())
      throw Error("Unexpected file in pages: " + path);
  }
for (const [path, data] of files) {
  const full = join(dest, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
}
console.log(files.size + " files. Static site ready in pages/");
