import { preview } from "./preview.mjs";
import { chromium } from "playwright";
import { once } from "node:events";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";

const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "msedge" } : {},
);
try {
  for (const web of [true, false]) {
    const server = web
      ? preview(4792)
      : spawn(process.execPath, ["server.mjs"], {
          env: { ...process.env, PORT: 4793, WRITTER_DB: ":memory:" },
        });
    try {
      await once(web ? server : server.stdout, web ? "listening" : "data");
      const p = await browser.newPage({
        serviceWorkers: "block",
        viewport: { width: 1380, height: 850 },
      });
      p.setDefaultTimeout(4500);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      const click = (k) =>
        p
          .locator('[data-do="' + k + '"]:visible')
          .first()
          .click();
      await p.goto(
        web ? "http://127.0.0.1:4792/pages/" : "http://127.0.0.1:4793/",
      );
      await click("deleteWriting:first");
      await p.getByText("Cancel", { exact: true }).click();
      assert.equal(await p.locator(".writingRow").count(), 3);
      await click("newbook");
      await p.fill("input[name=title]", "Shared");
      await p.click("form .primary");
      await click("settings");
      await click("deleteWriting:first");
      assert.equal(await p.locator("dialog li").count(), 2);
      await p.click("#confirmDelete");
      await p.waitForSelector("dialog", { state: "hidden" });
      await p.reload();
      await click("library");
      assert.equal(await p.locator(".writingRow").count(), 2);
      assert.equal(await p.locator('[data-do="open:first"]').count(), 0);
      await click("books");
      await p.locator(".bookrow").filter({ hasText: "Shared" }).click();
      assert.equal(await p.locator("form .primary").isDisabled(), true);
      await click("close");
      await click("library");
      for (const id of ["second", "draft"]) {
        await click("deleteWriting:" + id);
        await p.click("#confirmDelete");
        await p.waitForSelector("dialog", { state: "hidden" });
      }
      await p.reload();
      await p.locator("#opening h1").getByText("Untitled").waitFor();
      assert.equal(await p.locator(".writingRow").count(), 1);
      assert.deepEqual(errors, []);
      await p.close();
      console.log("Deletion OK", web ? "IndexedDB" : "SQLite");
    } finally {
      web ? server.close() : server.kill();
    }
  }
} finally {
  await browser.close();
}
