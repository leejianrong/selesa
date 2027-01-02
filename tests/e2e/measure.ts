/** Browser acceptance tests: sizes, sliders, phone layout and the no-WebGL message. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { openApp } from "../../scripts/serve.ts";
import { sizeToCm, volumeFor } from "../../src/model/sizes.ts";

const { page, errors, close } = await openApp();
// Nothing is fetched from anywhere but the site itself (no trackers).
const requested: string[] = [];
page.context().on("request", (request) => requested.push(request.url()));
await page.reload();
await page.waitForSelector("#result[data-bust]");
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
  // Two solves can take the same time, so clear the reading and wait for a new one.
  await result.evaluate((el) => delete (el as HTMLElement).dataset.ms);
  await page.locator(`[name=${name}]`).evaluate((el, v) => {
    (el as HTMLInputElement).value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await page.waitForFunction(() => document.querySelector<HTMLElement>("#result")!.dataset.ms);
}

// The size picker.
await page.selectOption("[name=cup]", "DD");
holds(await read(), sizeToCm(34, "DD"));
assert.match((await read()).text, /Size\s+34DD\s+\(UK\)/);
await page.selectOption("[name=system]", "US");
await page.selectOption("[name=cup]", "DDD");
assert.match((await read()).text, /Size\s+34DDD\s+\(US\)/);
await page.selectOption("[name=system]", "UK");
assert.match((await read()).text, /Size\s+34E\s+\(UK\)/);

// Typed measurements, in inches, and clamping.
await page.click("text=Measurements");
await page.selectOption("[name=unit]", "in");
await page.fill("[name=underbust]", "29.5");
await page.fill("[name=bust]", "36");
await page.click("text=Show");
holds(await read(), { underbust: 29.5 * 2.54, bust: 36 * 2.54 });
assert.match((await read()).text, /Model underbust\s+29\.\d in/);
await page.fill("[name=underbust]", "10");
await page.click("text=Show");
assert.match((await read()).text, /Adjusted to the nearest/);
await page.selectOption("[name=unit]", "cm");

// The build follows the size until its slider is moved.
await page.selectOption("[name=band]", "34");
await page.selectOption("[name=cup]", "AA");
const slight = await page.inputValue("[name=build]");
await page.selectOption("[name=cup]", "G");
assert.ok(Number(await page.inputValue("[name=build]")) > Number(slight));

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
await page.selectOption("[name=preset]", "Relaxed");
assert.equal(await page.inputValue("[name=sag]"), "0.6");
holds(await read(), sizeToCm(34, "DD"));
await slide("sag", "0.3");
assert.equal(await page.inputValue("[name=preset]"), "");
await page.click("summary:text-is('Left and right')");
await slide("rightCups", "1");
assert.match((await read()).text, /Volume\s+left \d+ ml, right \d+ ml/);
await page.click("#reset");
assert.equal(await page.inputValue("[name=height]"), "0.5");
assert.equal(await page.isVisible("#build-auto"), true);
await page.click("[aria-label='Skin tone 5']");
await page.selectOption("[name=view]", "full");
await page.selectOption("[name=view]", "torso");

// Clothed by default; declining the age question leaves it that way.
page.once("dialog", (dialog) => dialog.dismiss());
await page.click("#unclothed");
assert.equal(await page.isChecked("#unclothed"), false);

// A bra lifts the body on screen; the figures stay those of the body without it.
const braless = await read();
const picture = () => page.locator("#view").screenshot();
const before = await picture();
const fitted = () => page.waitForSelector("#result[data-worn]", { timeout: 60_000 });
await page.check("[name=bra]");
await fitted();
assert.equal(await page.isVisible("#fitting"), false);
assert.equal((await read()).volume, braless.volume);
const plum = await picture();
assert.ok(!plum.equals(before));
await page.click("[aria-label='Red']");
assert.ok(!(await picture()).equals(plum));
await page.click("#share");
assert.match(await page.inputValue("#link input"), /bra=3/);
assert.doesNotMatch(await page.inputValue("#link input"), /style=/);
// Each style changes the body again, and travels in the link.
for (const style of ["triangle", "bandeau", "bralette", "camisole", "bodysuit", "plunge", "balconette", "sports"]) {
  const last = await picture();
  await page.selectOption("[name=braStyle]", style);
  await page.waitForSelector(`#result[data-worn=${style}]`, { timeout: 60_000 });
  assert.ok(!(await picture()).equals(last));
}
assert.equal((await read()).volume, braless.volume);
await page.click("#share");
assert.match(await page.inputValue("#link input"), /style=sports/);
// A fabric set can be printed in the second colour; a painted bra takes artwork instead.
assert.ok(await page.isHidden("#print-row"));
await page.selectOption("[name=braStyle]", "ruched");
await page.waitForSelector("#result[data-worn=ruched]", { timeout: 60_000 });
assert.ok(await page.isVisible("#print-row"));
const plain = await picture();
await page.selectOption("[name=print]", "Dots");
assert.ok(!(await picture()).equals(plain));
await page.selectOption("[name=print]", "Plain");
// A look sets fabric, second colour and print together; a style with none hides the picker.
assert.ok(await page.isVisible("#look-row"));
const beforeLook = await picture();
await page.selectOption("[name=look]", { label: "Orange stripe" });
assert.ok(!(await picture()).equals(beforeLook));
assert.equal(await page.inputValue("[name=print]"), "1");
await page.click("[aria-label='Red']");
await page.click("[aria-label='Matching strings and edges']");
await page.selectOption("[name=print]", "Plain");
await page.selectOption("[name=braStyle]", "sports");
await page.waitForSelector("#result[data-worn=sports]", { timeout: 60_000 });
assert.ok(await page.isHidden("#print-row"));
assert.ok(await page.isHidden("#look-row"));
// Strings and edges can be a second colour, which also travels in the link.
const matching = await picture();
await page.click("[aria-label='White strings and edges']");
assert.ok(!(await picture()).equals(matching));
await page.click("#share");
assert.match(await page.inputValue("#link input"), /trim=2/);
const braLink = await page.inputValue("#link input");
// A pose moves the body and what it wears, not its figures, and travels in the link.
// The controls lie over the picture's box; only the body is compared.
const body = () => page.locator("#view").screenshot({ style: "#controls { visibility: hidden }" });
const stood = await body();
for (const name of ["relaxed", "hips", "sway", "turned"]) {
  const last = await picture();
  await page.selectOption("[name=pose]", name);
  await page.waitForSelector(`#result[data-pose=${name}]`, { timeout: 60_000 });
  assert.ok(!(await picture()).equals(last));
}
assert.equal((await read()).volume, braless.volume);
await page.click("#share");
assert.match(await page.inputValue("#link input"), /pose=turned/);
const posedLink = await page.inputValue("#link input");
// Rounded shoulders move the body too, travel in the link and leave the figures be.
const turned = await body();
await page.fill("[name=posture]", "1");
await page.waitForSelector("#result[data-posture='1']", { timeout: 60_000 });
assert.ok(!(await body()).equals(turned));
assert.equal((await read()).volume, braless.volume);
await page.click("#share");
assert.match(await page.inputValue("#link input"), /posture=1/);
await page.fill("[name=posture]", "0");
await page.selectOption("[name=pose]", "standing");
await page.waitForSelector("#result[data-pose=standing]", { timeout: 60_000 });
assert.ok((await body()).equals(stood));
await page.click("#share");
assert.doesNotMatch(await page.inputValue("#link input"), /pose=/);
// A movement is worked out, then plays; turned off, the body stands as before.
for (const move of ["jump", "walk"]) {
await page.selectOption("[name=motion]", move);
await page.waitForSelector("#result[data-motion=playing]", { timeout: 120_000 });
const midair = await body();
// Some frames of a loop look alike, and a slow runner may land on one twice: look across a whole loop.
let moved = false;
for (let look = 0; look < 8 && !moved; look++) {
  await page.waitForTimeout(150);
  moved = !(await body()).equals(midair);
}
assert.ok(moved);
assert.equal((await read()).volume, braless.volume);
await page.selectOption("[name=motion]", "");
assert.equal(await page.getAttribute("#result", "data-motion"), null);
assert.ok((await body()).equals(stood));
}
// Unclothed is the body alone, and taking the bra off leaves no trace of it.
page.once("dialog", (dialog) => dialog.accept());
await page.click("#unclothed");
assert.equal(await page.getAttribute("#result", "data-worn"), null);
await page.click("#unclothed");
await fitted();
await page.uncheck("[name=bra]");
await page.click("#share");
assert.doesNotMatch(await page.inputValue("#link input"), /bra=/);

// A copied link rebuilds the same body in a fresh browser, clothed and without detail.
await page.selectOption("[name=cup]", "F");
await slide("sag", "0.4");
await page.click("[aria-label='Skin tone 5']");
page.once("dialog", (dialog) => dialog.accept());
await page.click("#unclothed");
await page.click("#share");
const link = await page.inputValue("#link input");
assert.doesNotMatch(link, /unclothed/);
const shared = await read();
// Nipple detail is offered only unclothed, starts off, stays out of links, and
// is off again once the body has been clothed.
assert.equal(await page.isVisible("#detail-row"), true);
assert.equal(await page.isChecked("#detail"), false);
assert.equal(await page.isVisible("#detail-options"), false);
await page.check("#detail");
for (const name of ["areolaSize", "areolaTone", "nippleSize", "nippleProjection"]) await page.fill(`[name=${name}]`, "1");
await page.click("#share");
assert.equal(await page.inputValue("#link input"), link);
await page.click("#unclothed");
assert.equal(await page.isVisible("#detail-row"), false);
page.once("dialog", (dialog) => dialog.accept());
await page.click("#unclothed");
assert.equal(await page.isChecked("#detail"), false);
await page.check("#detail"); // left on: a shader that fails to build is an error below

const other = await page.context().browser()!.newContext();
const visitor = await other.newPage();
const ready = () => visitor.waitForFunction(() => document.querySelector<HTMLElement>("#result")!.dataset.volume);
await visitor.goto(link);
await ready();
assert.equal(await visitor.locator("#result").getAttribute("data-volume"), String(shared.volume));
assert.equal(await visitor.inputValue("[name=sag]"), "0.4");
assert.equal(await visitor.getAttribute("[aria-label='Skin tone 5']", "aria-pressed"), "true");
assert.equal(await visitor.isChecked("#unclothed"), false);
await visitor.goto(braLink);
await visitor.waitForSelector("#result[data-worn]", { timeout: 60_000 });
assert.equal(await visitor.isChecked("[name=bra]"), true);
assert.equal(await visitor.getAttribute("[aria-label='Red']", "aria-pressed"), "true");
assert.equal(await visitor.inputValue("[name=braStyle]"), "sports");
assert.equal(await visitor.getAttribute("[aria-label='White strings and edges']", "aria-pressed"), "true");
await visitor.waitForSelector("#result[data-worn=sports]", { timeout: 60_000 });
// A link made before there were styles still gives the soft cup.
await visitor.goto(braLink.replace("&style=sports", ""));
await visitor.waitForSelector("#result[data-worn=soft]", { timeout: 60_000 });
assert.equal(await visitor.inputValue("[name=braStyle]"), "soft");
await visitor.goto(posedLink);
await visitor.waitForSelector("#result[data-pose=turned]", { timeout: 60_000 });
assert.equal(await visitor.inputValue("[name=pose]"), "turned");
await visitor.goto(link.replace("v=1", "v=9"));
await visitor.waitForFunction(() => document.querySelector("#result")!.textContent!.includes("different version"));
await other.close();

await page.click("#unclothed");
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

// The notes and both licence texts are there.
await page.goto(new URL("./", page.url()).href);
await page.click("text=About and privacy");
assert.match(await page.innerText("#about"), /Illustration only[\s\S]*no accounts, cookies, analytics/);
for (const link of await page.locator("#about a").all()) {
  const response = await page.request.get(new URL((await link.getAttribute("href"))!, page.url()).href);
  assert.match(await response.text(), /Apache License|MIT License|Open Font License/i);
}
await page.goto(new URL("?speed", page.url()).href);
await page.waitForFunction(() => /\d+ frames per second/.test(document.querySelector("#speed")!.textContent!));
assert.match(await page.locator("#result").innerText(), /Updated in \d+ ms/);

assert.ok(requested.length > 3);
assert.deepEqual(requested.filter((url) => new URL(url).origin !== new URL(page.url()).origin), []);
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
