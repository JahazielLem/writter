import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = new URL("./pages/", import.meta.url);
export function preview(port = 4782) {
  return createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path === "/" || path === "/pages") {
      res.writeHead(302, { Location: "/pages/" });
      res.end();
      return;
    }
    const name = path === "/pages/" ? "index.html" : path.slice(7);
    if (
      req.method !== "GET" ||
      !path.startsWith("/pages/") ||
      !/^[@A-Za-z0-9_.\/-]+$/.test(name) ||
      name.includes("..")
    ) {
      res.writeHead(404);
      res.end();
      return;
    }
    try {
      const data = await readFile(new URL(name, root));
      res.writeHead(200, {
        "Content-Type":
          {
            js: "text/javascript",
            html: "text/html; charset=utf-8",
            css: "text/css",
            woff2: "font/woff2",
            wasm: "application/wasm",
          }[name.split(".").pop()] || "text/plain",
        "Cache-Control": "no-cache",
      });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }).listen(port, "127.0.0.1");
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  preview().on("listening", () => console.log("http://127.0.0.1:4782/pages/"));
