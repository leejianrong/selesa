/** The gallery shows each set without a body, in 3D and flat. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
try {
  await page.goto(`${server.resolvedUrls!.local[0]}gallery.html`);
  await page.waitForSelector("#stage[data-ready]");
  assert.equal(await page.locator("button.design").count(), 13);
  // Another set loads and is the one marked.
  await page.getByRole("button", { name: "Bodysuit" }).click();
  await page.waitForSelector("#stage[data-ready=bodysuit]");
  assert.equal(await page.locator("button.design[aria-pressed=true]").innerText(), "Bodysuit");
  // Something is drawn, and another set looks different.
  const stage = page.locator("#stage");
  const bodysuit = await stage.screenshot();
  await page.getByRole("button", { name: "Triangle bikini" }).click();
  await page.waitForSelector("#stage[data-ready=triangle]");
  assert.ok(!(await stage.screenshot()).equals(bodysuit));
  // Flat: the pattern pieces, a bikini has a top and one bottom, a lingerie set front, back and briefs.
  await page.getByRole("button", { name: "Flat" }).click();
  assert.equal(await page.locator("#flat figure").count(), 2);
  await page.getByRole("button", { name: "Bralette set" }).click();
  assert.equal(await page.locator("#flat figure").count(), 3);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
