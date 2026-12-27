import { preview } from "./preview.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { once } from "node:events";
const server = preview(4784);
let b;
try {
  await once(server, "listening");
  b = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const p = await ctx.newPage();
  const failures = [];
  ctx.on("request", (r) => {
    if (r.url().startsWith("edge://")) return;
    if (
      r.method() !== "GET" ||
      !r.url().startsWith("http://127.0.0.1:4784/pages/")
    )
      failures.push(r.url());
  });
  p.on("pageerror", (e) => {
    console.log(e);
    failures.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  p.setDefaultTimeout(6000);
  const click = (k) =>
    p
      .locator('[data-do="' + k + '"]:visible')
      .first()
      .click();
  const manuscript = p.locator("#paper .tiptap");
  const paste = async (text) =>
    manuscript.evaluate((el, s) => {
      el.focus();
      const data = new DataTransfer();
      data.setData("text/plain", s);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, text);
  await p.goto("http://127.0.0.1:4784/pages/");
  await manuscript.waitFor();
  assert.equal(await p.locator('[data-do="panel:ai"]').count(), 0);
  assert.equal(await p.locator("h1").first().textContent(), "The Brass Bell");
  assert.equal(await manuscript.locator("[data-voice=echo]").count(), 1);
  await click("left");
  await click("new");
  await p.fill("form input", "First draft");
  await p.click("form .primary");
  await click("rules");
  await p.check("[name=auto]");
  await p.check("[name=voice]");
  await p.click("#saveRules");
  await paste('- ¿ Me escuchas ?...\n\n" Ahora " ,  dijo.');
  await p.waitForTimeout(500);

  assert.equal(await manuscript.locator("p").count(), 3);
  assert.equal(
    await manuscript.locator("[data-voice=dialog]").innerText(),
    "—¿Me escuchas?…",
  );
  assert.equal(
    await manuscript.locator("[data-voice=echo]").innerText(),
    "«Ahora», dijo.",
  );
  await click("undo");
  assert.equal(await manuscript.textContent(), "");
  await click("redo");
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await p.waitForFunction(
    () => document.querySelector("#saved").textContent === "Saved",
  );
  await p.reload();
  await manuscript.getByText("«Ahora», dijo.").waitFor();
  await click("rules");
  await p.selectOption("[name=quotes]", "curly");
  await p.screenshot({ path: "mobile-rules.png" });
  await p.click("#applyRules");
  await manuscript.getByText("“Ahora”, dijo.").waitFor();
  await click("undo");
  await manuscript.getByText("«Ahora», dijo.").waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "mobile-writing.png" });
  // Select one paragraph only and verify adjacent text stays intact.
  await manuscript.evaluate((el) => {
    const t = el.querySelector("p:last-child").firstChild;
    const sel = getSelection();
    sel.setBaseAndExtent(t, 0, t, t.length);
  });
  await p.waitForTimeout(150);
  await click("rules");
  await p.getByText("Format selection").waitFor();
  await p.click("#applyRules");
  await manuscript.getByText("“Ahora”, dijo.").waitFor();
  assert.equal(
    await manuscript.locator("p").first().innerText(),
    "—¿Me escuchas?…",
  );
  await click("left");
  await click("new");
  await p.fill("form input", "Un escrito");
  await p.click("form .primary");
  await paste("Quiero escrivir");
  await click("more");
  await click("tool:spell");
  await click("word:escrivir");
  await click("fix:escribir");
  await manuscript.getByText("Quiero escribir").waitFor();
  await p.waitForTimeout(450);
  await click("export");
  const dl = p.waitForEvent("download");
  await click("backup");
  const download = await dl;
  await click("export");
  const fc = p.waitForEvent("filechooser");
  await click("restore");
  p.once("dialog", (d) => d.accept());
  await (
    await fc
  ).setFiles({
    name: "Writter.json",
    mimeType: "application/json",
    buffer: await (
      await import("node:fs/promises")
    ).readFile(await download.path()),
  });
  await p.getByText("Library imported").waitFor();
  assert.equal(await p.locator("#left .row").count(), 10);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [844, 390],
    [1366, 840],
  ]) {
    await p.setViewportSize({ width, height });
    const sizes = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      innerWidth,
    ]);
    assert.equal(sizes[0], sizes[1]);
  }
  // The imported copy can start on any writing. Load that language before going offline.
  await click("spell");
  await p.getByRole("heading", { name: "Spelling", exact: true }).waitFor();
  await click("close");
  await ctx.setOffline(true);
  await p.reload();
  await manuscript.waitFor();
  await click("spell");
  await p.locator("dialog h2").getByText("Spelling").waitFor();
  assert.deepEqual(failures, []);
  console.log(
    "OK • offline reload, dictionaries, responsive widths, undo, formatting, backup and restore",
  );
} finally {
  await b?.close();
  server.close();
}
