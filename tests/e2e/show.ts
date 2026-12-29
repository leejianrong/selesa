/** The runway: walkers are fitted, walk along the stage, and can change design. */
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
  await page.goto(`${server.resolvedUrls!.local[0]}show.html?walkers=2`);
  await page.waitForSelector("#status[data-ready]", { timeout: 240_000 });
  assert.equal(await page.locator(".performer").count(), 2);
  const stage = page.locator("#view");
  const at = async (time: number) => {
    await page.evaluate((t) => (window as any).runway.at(t), time);
    await page.waitForTimeout(200);
    return stage.screenshot();
  };
  // Walkers move along the stage.
  const early = await at(2);
  const later = await at(5);
  assert.ok(!early.equals(later));
  // A new design is fitted, and then looks different.
  await page.locator(".performer").first().getByLabel("Design").selectOption("bandeau");
  await page.waitForFunction(() => document.querySelector(".performer h3 span")?.textContent === "ready", undefined, { timeout: 120_000 });
  assert.ok(!(await at(2)).equals(early));
  // Another camera shows the same moment differently, and the free one hands the view to the viewer.
  const wide = await at(12);
  await page.getByLabel("Camera").selectOption("close");
  await page.waitForTimeout(200);
  assert.ok(!(await stage.screenshot()).equals(wide));
  await page.getByLabel("Camera").selectOption("free");
  assert.equal(await page.getAttribute("#camera", "value"), null);
  // Play runs it again, and pause holds the picture.
  await page.getByRole("button", { name: "Play" }).click();
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.waitForTimeout(100);
  const held = await stage.screenshot();
  await page.waitForTimeout(400);
  assert.ok((await stage.screenshot()).equals(held));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
