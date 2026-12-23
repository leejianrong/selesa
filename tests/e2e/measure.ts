/** Browser acceptance tests: sizes, sliders, phone layout and the no-WebGL message. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { openApp } from "../../scripts/serve.ts";
import { sizeToCm, volumeFor } from "../../src/model/sizes.ts";

const { page, errors, close } = await openApp();
const result = page.locator("#result");

async function read() {
  const data = await result.evaluate((el) => ({ ...(el as HTMLElement).dataset }));
  return {
    underbust: Number(data.underbust),
    volume: Number(data.volume),
    height: Number(data.height),
    ms: Number(data.ms),
    text: await result.innerText(),
  };
}
function holds(shown: Awaited<ReturnType<typeof read>>, want: { underbust: number; bust: number }) {
  assert.ok(Math.abs(shown.underbust - want.underbust) <= 2, shown.text);
  assert.ok(Math.abs(shown.volume / volumeFor(want) - 1) <= 0.05, shown.text);
}
/** Moves a slider and waits for the body to be solved again. */
async function slide(name: string, value: string) {
  const before = await result.getAttribute("data-ms");
  await page.locator(`[name=${name}]`).evaluate((el, v) => {
    (el as HTMLInputElement).value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await page.waitForFunction((old) => document.querySelector<HTMLElement>("#result")!.dataset.ms !== old, before);
}

// The size picker.
await page.selectOption("[name=cup]", "DD");
holds(await read(), sizeToCm(34, "DD"));
assert.match((await read()).text, /Size 34DD \(UK\)/);
await page.selectOption("[name=system]", "US");
await page.selectOption("[name=cup]", "DDD");
assert.match((await read()).text, /Size 34DDD \(US\)/);
await page.selectOption("[name=system]", "UK");
assert.match((await read()).text, /Size 34E \(UK\)/);

// Typed measurements, in inches, and clamping.
await page.click("text=Measurements");
await page.selectOption("[name=unit]", "in");
await page.fill("[name=underbust]", "29.5");
await page.fill("[name=bust]", "36");
await page.click("text=Show");
holds(await read(), { underbust: 29.5 * 2.54, bust: 36 * 2.54 });
assert.match((await read()).text, /Model underbust 29\.\d in/);
await page.fill("[name=underbust]", "10");
await page.click("text=Show");
assert.match((await read()).text, /Adjusted to the nearest/);
await page.selectOption("[name=unit]", "cm");

// Height and build change the body while the size holds.
await page.selectOption("[name=cup]", "DD");
await page.selectOption("[name=band]", "34");
const start = await read();
await page.click("summary:text-is('Body')");
await slide("height", "0.9");
await slide("build", "0.8");
const changed = await read();
holds(changed, sizeToCm(34, "DD"));
assert.ok(changed.height > start.height + 5, changed.text);
await page.click("text=Breast shape");
await slide("projection", "1");
await slide("firmness", "-1");
holds(await read(), sizeToCm(34, "DD"));
await slide("sag", "0.7");
holds(await read(), sizeToCm(34, "DD"));
await page.click("summary:text-is('Left and right')");
await slide("rightCups", "1");
assert.match((await read()).text, /Volume left \d+ ml, right \d+ ml/);
await page.click("#reset");
assert.equal(await page.inputValue("[name=height]"), "0.5");
await page.click("[aria-label='Skin tone 5']");
await page.selectOption("[name=view]", "full");
await page.selectOption("[name=view]", "torso");

// Clothed by default; declining the age question leaves it that way.
page.once("dialog", (dialog) => dialog.dismiss());
await page.click("#unclothed");
assert.equal(await page.isChecked("#unclothed"), false);
console.log(`solve in this browser: ${(await read()).ms.toFixed(0)} ms`);

// On a phone the controls sit below the body and nothing overflows sideways.
await page.setViewportSize({ width: 390, height: 844 });
const canvas = (await page.locator("#view").boundingBox())!;
const controls = (await page.locator("#controls").boundingBox())!;
assert.ok(controls.y >= canvas.y + canvas.height - 1);
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
await page.screenshot({ path: "runs/phone.png" });

await page.goto(new URL("review.html", page.url()).href);
await page.waitForFunction(() => document.querySelector("#result")!.textContent!.includes("reviewed"));
await page.click("button[value=wrong]");
assert.match(await result.innerText(), /1 of 154 reviewed/);

assert.deepEqual(errors, []);
await close();

// Without WebGL the page says why nothing is shown.
const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
const browser = await chromium.launch({ args: ["--disable-webgl", "--disable-webgl2"] });
const bare = await browser.newPage();
await bare.goto(server.resolvedUrls!.local[0]);
await bare.waitForFunction(() => document.querySelector("#result")!.textContent!.includes("WebGL"));
await browser.close();
await server.close();
console.log("e2e passed");
