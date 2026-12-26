import { spawn } from "node:child_process";
const url = "http://127.0.0.1:" + (process.env.PORT || 4781);
const running = await fetch(url)
  .then((r) => r.text())
  .then((t) => t.includes("<title>Writter</title"))
  .catch(() => false);
if (!running) await import("./server.mjs");
const [cmd, ...args] =
  process.platform === "win32"
    ? ["rundll32.exe", "url.dll,FileProtocolHandler", url]
    : [process.platform === "darwin" ? "open" : "xdg-open", url];
spawn(cmd, args, { stdio: "ignore" }).on("error", () => console.log(url));
