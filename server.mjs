import { planDeletion } from "./delete-writing.js";
import { withVariants } from "./lexicon.js";
import { exampleLibrary, motifGuide } from "./example.js";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { build } from "esbuild";
import { createHunspellFromStrings } from "hunspell-wasm";
import { askCLI } from "./providers.mjs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
await build({
  loader: { ".md": "text" },
  entryPoints: ["app.js"],
  define: { LOCAL_ONLY: "false" },
  bundle: true,
  minify: true,
  outfile: "public/app.js",
});
mkdirSync("data", { recursive: true });
const db = new DatabaseSync(process.env.WRITTER_DB || "data/writter.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS docs(id TEXT PRIMARY KEY,rev INTEGER,body TEXT)",
);
const put = db.prepare("INSERT INTO docs VALUES(?,1,?)");
if (!db.prepare("SELECT id FROM docs LIMIT 1").get()) {
  const seed =
    !process.env.WRITTER_DB && existsSync("data/seed.json")
      ? JSON.parse(readFileSync("data/seed.json"))
      : exampleLibrary();
  db.exec("BEGIN");
  for (const item of seed) put.run(item.id, JSON.stringify(item));
  db.exec("COMMIT");
}
const port = Number(process.env.PORT || 4781),
  host = "127.0.0.1:" + port;
const ollama = "http://127.0.0.1:11434/api/";
const dictionaries = new Map();
async function loadDictionary(code) {
  if (!dictionaries.has(code)) {
    dictionaries.set(
      code,
      import("dictionary-" + code).then(({ default: d }) =>
        Promise.resolve(
          createHunspellFromStrings(d.aff.toString(), d.dic.toString()),
        ).then((dict) => withVariants(dict, code, d.dic.toString())),
      ),
    );
  }
  return dictionaries.get(code);
}
createServer(async (req, res) => {
  function reply(value, code = 200, type = "application/json") {
    res.writeHead(code, {
      "Content-Type": type,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
    });
    res.end(type === "application/json" ? JSON.stringify(value) : value);
  }
  try {
    if (
      req.headers.host !== host ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return reply("Invalid origin", 403);
    const path = req.url.split("?")[0];
    if (path === "/motifs")
      return reply(
        !process.env.WRITTER_DB && existsSync("data/motifs.txt")
          ? readFileSync("data/motifs.txt", "utf8")
          : motifGuide,
      );
    if (req.method === "POST") {
      if (req.headers["content-type"] !== "application/json")
        return reply("Invalid format", 400);
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > (path === "/import" ? 96000000 : 12000000))
          return reply("Request too large", 413);
      }
      const body = JSON.parse(raw);
      if (path === "/import") {
        if (!Array.isArray(body) || !body.length)
          return reply("Invalid import", 400);
        db.exec("BEGIN");
        try {
          for (const { rev, mcp, ...item } of body)
            put.run(item.id, JSON.stringify(item));
          db.exec("COMMIT");
          return reply(true);
        } catch {
          db.exec("ROLLBACK");
          return reply("Nothing imported. Check your backup.", 400);
        }
      }
      if (path === "/delete-writing") {
        db.exec("BEGIN IMMEDIATE");
        try {
          const records = db
            .prepare("SELECT body,rev FROM docs")
            .all()
            .map((row) => ({ ...JSON.parse(row.body), rev: row.rev }));
          const plan = planDeletion(records, body);
          if (!plan) {
            db.exec("ROLLBACK");
            return reply("Library changed. Reload and try again.", 409);
          }
          db.prepare("DELETE FROM docs WHERE id=?").run(plan.removed);
          const update = db.prepare("UPDATE docs SET body=?,rev=? WHERE id=?");
          for (const { rev, ...item } of plan.updates) {
            if (rev === 1) put.run(item.id, JSON.stringify(item));
            else update.run(JSON.stringify(item), rev, item.id);
          }
          db.exec("COMMIT");
          return reply(plan);
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      }
      if (path === "/save") {
        const { rev, id, ...doc } = body;
        if (rev) {
          if (
            !db
              .prepare("UPDATE docs SET body=?,rev=rev+1 WHERE id=? AND rev=?")
              .run(JSON.stringify({ ...doc, id }), id, rev).changes
          )
            return reply(
              "This writing changed in another window. Copy your edits and reload.",
              409,
            );
        } else put.run(id, JSON.stringify({ ...doc, id }));
        return reply((rev || 0) + 1);
      }
      if (path === "/spell" || path === "/suggest") {
        const languages = [...new Set(body.languages || ["es"])].filter((k) =>
          ["es", "en", "de", "fr", "pt", "it"].includes(k),
        );
        if (!languages.length) return reply("Select a dictionary", 400);
        const checks = await Promise.all(languages.map(loadDictionary));
        if (path === "/spell")
          return reply(
            body.words
              .filter((w) => !checks.some((c) => c.testSpelling(w)))
              .slice(0, body.live ? 1000 : 30),
          );
        if (body.word.length > 24) return reply([]);
        const suggestions = checks.map((c) =>
          c.getSpellingSuggestions(body.word).slice(0, 8),
        );
        return reply(
          [
            ...new Set(
              Array.from({ length: 8 }, (_, i) => suggestions.map((a) => a[i]))
                .flat()
                .filter(Boolean),
            ),
          ].slice(0, 12),
        );
      }
      if (path === "/chat") {
        const { provider = "ollama", model, messages } = body;
        if (provider !== "ollama") {
          try {
            return reply(await askCLI(provider, messages));
          } catch (e) {
            return reply(e.message, 502);
          }
        }
        const r = await fetch(ollama + "chat", {
          method: "POST",
          body: JSON.stringify({
            model,
            messages,
            stream: false,
            options: { num_ctx: 8192, num_predict: 2048 },
          }),
          signal: AbortSignal.timeout(300000),
        });
        const msg = (await r.json()).message?.content
          ?.replace(/<think>[\s\S]*?<\/think>/g, "")
          .trim();
        return msg
          ? reply(msg)
          : reply(
              "No response. Try a different model or shorter passage.",
              502,
            );
      }
    }
    if (path === "/models")
      return reply(
        (await (await fetch(ollama + "tags")).json()).models
          .map((m) => m.name)
          .filter((m) => !m.includes("cloud")),
      );
    if (path === "/docs")
      return reply(
        db
          .prepare("SELECT * FROM docs")
          .all()
          .map((x) => ({ ...JSON.parse(x.body), rev: x.rev })),
      );
    if (
      path === "/" ||
      /^\/[\w.-]+\.(js|css|jpg)$/.test(path) ||
      /^\/node_modules\/@fontsource(-variable)?\/[\w-]+\/files\/[\w-]+\.woff2$/.test(
        path,
      )
    ) {
      const f =
        path === "/"
          ? "public/index.html"
          : path.startsWith("/node_modules/")
            ? "." + path
            : "public" + path;
      if (existsSync(f))
        return reply(
          readFileSync(f),
          200,
          {
            html: "text/html; charset=utf-8",
            js: "text/javascript",
            css: "text/css",
            woff2: "font/woff2",
            jpg: "image/jpeg",
          }[f.split(".").pop()],
        );
    }
    reply("Unavailable", 404);
  } catch (e) {
    console.error(e.message);
    reply("Request failed. Check your local server and provider.", 500);
  }
}).listen(port, "127.0.0.1", () => console.log("http://" + host));
