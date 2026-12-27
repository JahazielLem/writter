import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "./preview.mjs";
import { once } from "node:events";
const server = preview(4786);
let browser;
try {
  await once(server, "listening");
  browser = await chromium.launch(
    process.platform === "win32" ? { channel: "msedge" } : {},
  );
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage({
    viewport: { width: 1390, height: 880 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(5000);
  const url = "http://127.0.0.1:4786/pages/";
  const paper = page.locator("#paper .tiptap");
  const click = (k) =>
    page
      .locator('[data-do="' + k + '"]:visible')
      .first()
      .click();
  const save = () => page.locator("form .primary").click();
  const paragraphs = paper.locator("p");
  const text = () => paragraphs.allInnerTexts();
  async function select(i, line, anchor, head = anchor, last = line) {
    await paragraphs.nth(i).evaluate(
      (p, [a, b, x, y]) => {
        p.parentElement.focus();
        const walker = document.createTreeWalker(
          p,
          NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        );
        const rows = [[]];
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (node.nodeName === "BR") rows.push([]);
          else if (node.nodeType === Node.TEXT_NODE) rows.at(-1).push(node);
        }
        function at(row, offset) {
          for (const node of rows[row]) {
            if (offset <= node.length) return [node, offset];
            offset -= node.length;
          }
          throw Error("Invalid test offset");
        }
        getSelection().setBaseAndExtent(...at(a, x), ...at(b, y));
      },
      [line, last, anchor, head],
    );
    await page.waitForTimeout(90);
  }
  await page.goto(url);
  await paper.waitFor();
  await click("new");
  await page.fill("input[name=title]", "Signals");
  await save();
  const original = [
    "North",
    "-West",
    "East at noon",
    "South",
    "Five",
    "Six",
    "Seven",
    "Eight",
  ];
  await paper.evaluate((el, lines) => {
    el.focus();
    document.execCommand(
      "insertHTML",
      false,
      "<p>" + lines.join("<br>") + "</p><p>Next block</p>",
    );
  }, original);
  assert.deepEqual(await text(), [original.join("\n"), "Next block"]);
  const expected = [...original];
  async function check() {
    assert.deepEqual(await text(), [expected.join("\n"), "Next block"]);
    assert.equal(await paragraphs.first().locator("br").count(), 7);
  }
  await select(0, 1, 2);
  await click("voice:inner");
  expected[1] = "—West";
  await check();
  await click("voice:inner");
  await check();
  await click("undo");
  expected[1] = "-West";
  await check();
  await select(0, 2, 12, 8);
  await click("voice:echo");
  expected[2] = "East at «noon»";
  await check();
  await click("voice:dialog");
  expected[2] = "East at —noon";
  await check();
  await click("voice:self");
  expected[2] = "East at noon";
  await check();
  await select(0, 3, 0, 0, 6);
  await page.keyboard.press("Alt+3");
  for (const j of [3, 4, 5]) expected[j] = "—" + original[j];
  await check();
  await click("undo");
  expected.splice(3, 3, ...original.slice(3, 6));
  await check();
  await click("newProfile");
  await page.fill("[name=profile]", "Sam");
  await page.fill("[name=innerOpen]", "[");
  await page.fill("[name=innerClose]", "]");
  await save();
  await select(0, 4, 1);
  await click("voice:inner");
  expected[4] = "[Five]";
  await check();
  await page.waitForTimeout(470);
  await page.reload();
  await paper.waitFor();
  await check();
  assert.equal(
    await page.locator("#voiceProfile option:checked").innerText(),
    "Sam",
  );
  await select(0, 4, 1, 5);
  await click("voice:echo");
  expected[4] = "«Five»";
  await check();
  await click("new");
  await page.fill("input[name=title]", "More signals");
  await save();
  await click("voice:inner");
  await page.keyboard.type("New");
  assert.equal(await paper.textContent(), "[New]");
  await page.selectOption("#voiceProfile", "default");
  await select(0, 0, 2);
  await click("voice:inner");
  assert.equal(await paper.textContent(), "—New");
  await click("settings");
  await page.locator("dialog .close").click();
  assert.deepEqual(errors, []);
  console.log(
    "OK: exact and reversed ranges, hard breaks, exclusive end, undo, voice switching, persistent profiles and empty lines",
  );
} finally {
  await browser?.close();
  server.close();
}
