import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { once } from "node:events";
const server = spawn(process.execPath, ["server.mjs"], {
  env: { ...process.env, PORT: 4783, WRITTER_DB: ":memory:" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } }),
    errors = [];
  p.on("pageerror", (e) => {
    errors.push(e);
    console.log(e);
  });
  p.setDefaultTimeout(6500);
  const click = (k) =>
    p
      .locator('[data-do="' + k + '"]:visible')
      .first()
      .click();
  const fill = (k, v) => p.locator(k).fill(v);
  await p.goto("http://127.0.0.1:4783/");
  await p.waitForSelector("#paper .tiptap");
  assert.equal(await p.locator("#opening h1").textContent(), "The Brass Bell");
  const suggestions = await p.request.post("http://127.0.0.1:4783/suggest", {
    data: { word: "autoengano", languages: ["es"] },
  });
  assert.equal((await suggestions.json())[0], "autoengaño");
  await click("settings");
  assert.equal(await p.isChecked("[name=mcp]"), false);
  await p.check("[name=mcp]");
  await p.click("form .primary");
  await p.waitForTimeout(450);
  const items = await (
    await p.request.get("http://127.0.0.1:4783/docs")
  ).json();
  assert.equal(items.find((d) => d.id === "first").mcp, true);
  await click("export");
  const fc = p.waitForEvent("filechooser");
  await click("restore");
  p.once("dialog", (d) => d.accept());
  await (
    await fc
  ).setFiles({
    name: "copy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify([items.find((d) => d.id === "first")])),
  });
  await p.getByText("Library imported").waitFor();
  await click("settings");
  assert.equal(await p.isChecked("[name=mcp]"), false);
  await click("close");
  const spell = await p.request.post("http://127.0.0.1:4783/spell", {
    data: {
      languages: ["es", "en", "de", "fr", "pt", "it"],
      words: [
        "cielo",
        "writing",
        "Bücher",
        "écrire",
        "coração",
        "ciao",
        "zxyyyq",
      ],
    },
  });
  assert.deepEqual(await spell.json(), ["zxyyyq"]);
  await click("new");
  await fill("form input", "Test writing");
  await p.click("form .primary");
  await click("rules");
  await p.check("input[name=auto]");
  await p.click("#saveRules");
  await click("addnote");
  await p.locator("#secondary .tiptap").evaluate((el) => {
    el.focus();
    const data = new DataTransfer();
    data.setData("text/plain", "- Una pausa...");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await p.locator("#secondary").getByText("—Una pausa…").waitFor();

  await fill("#secondary .tiptap", "Mi borrador");
  await p.waitForTimeout(500);
  await p.reload();
  await p.getByText("Mi borrador").waitFor();
  const popup = p.waitForEvent("popup");
  await p.locator('#side [data-do^="pop"]').click();
  const other = await popup;
  await other.locator("#paper .tiptap").fill("Mi borrador actualizado");
  await p.locator("#secondary").getByText("Mi borrador actualizado").waitFor();
  await other.close();
  await click("panel:archive");
  await fill("#search", "borrador");
  await p.locator("#results button").first().click();
  await p
    .locator("#paper")
    .getByText(/Mi borrador/)
    .first()
    .waitFor();
  await click("panel:voices");
  await click("theme");
  const theme = await p.locator("html").getAttribute("data-theme");
  await p.reload();
  await p.waitForSelector("#paper .tiptap");
  assert.equal(await p.locator("html").getAttribute("data-theme"), theme);
  await click("new");
  await fill("input[name=title]", "Free writing");
  await p.locator("form .primary").click();
  await click("languages");
  await p.check("input[name=en]");
  await p.locator("form .primary").click();
  await p.locator("footer").getByText("ES + EN").waitFor();
  await click("newbook");
  await fill("input[name=title]", "Libro de prueba");
  await p.locator(".entry").nth(1).locator("[type=checkbox]").check();
  await p.locator(".entry").nth(1).locator("[data-do=up]").click();
  await p.locator("form button.primary").click();
  await p.waitForSelector("[data-do=editbook]");
  assert.equal(await p.locator("#left .row").count(), 2);
  await click("library");
  await click("newbook");
  await fill("input[name=title]", "Second collection");
  await p.locator("form .primary").click();
  assert.equal(await p.locator("#left .row").count(), 1);
  await fill("#paper .tiptap", "Quiero escrivir");
  await click("voice:inner");
  await p.waitForSelector("#paper [data-voice=inner]");
  await click("spell");
  await click("word:escrivir");
  await click("fix:escribir");
  await p
    .locator("#paper")
    .getByText(/Quiero escribir/)
    .waitFor();
  await click("labels");
  await click("template");
  await fill("input[name=inner]", "El sabio");
  await p.locator("form button.primary").click();
  await p.waitForTimeout(550);
  await p.reload();
  await p.locator("#panel").getByText("El sabio").waitFor();
  await p.route("**/models", (r) => r.fulfill({ json: ["test"] }));
  await p.route("**/chat", (r) => r.fulfill({ json: "Respuesta privada" }));
  await p.reload();
  await click("panel:ai");
  await p.selectOption("#provider", "claude");
  assert.equal(await p.isChecked("#include"), false);
  await p.selectOption("#provider", "codex");
  assert.equal(await p.isChecked("#include"), false);
  await p.selectOption("#provider", "ollama");
  await fill("#prompt", "prueba");
  const request = p.waitForRequest("**/chat");
  await click("send");
  await p.getByText("Respuesta privada").waitFor();
  const guide = (await request).postDataJSON().messages[0];
  assert.equal(guide.role, "system");
  assert.ok(guide.content.includes("‹Ojalá se quede›"));
  assert.ok(guide.content.includes("incluido […]"));
  await click("pin:1");
  await p.selectOption("#mode", { index: 2 });
  assert.equal(await p.locator(".msg").count(), 0);
  await click("shared");
  assert.equal(
    await p.locator("dialog textarea").inputValue(),
    "Respuesta privada",
  );
  await click("close");
  await click("panel:voices");
  await p.setViewportSize({ width: 390, height: 844 });
  await click("right");
  await p.waitForSelector("#panel .voice");
  await click("right");
  await p.setViewportSize({ width: 1366, height: 820 });
  await click("export");
  await click("print");
  await p.waitForSelector("#print section", { state: "attached" });
  assert.match(await p.locator("#print").textContent(), /Quiero escribir/);
  await click("books");
  await p.locator(".bookrow").filter({ hasText: "Libro de prueba" }).click();
  assert.equal(await p.locator("#left .row").count(), 2);
  await p.locator("#left .row").last().click();
  await p.locator("#paper").getByText("Quiero escribir").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "OK: notas, archivo, libro, voces, corrección, persistencia, chats simulados, contexto, impresión",
  );
} finally {
  await browser?.close();
  server.kill();
}
