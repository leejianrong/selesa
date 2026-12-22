/** Browser acceptance test: typed sizes show up on the model. */
import assert from "node:assert/strict";
import { openApp } from "../../scripts/serve.ts";

const { page, errors, close } = await openApp();

async function show(fields: Record<string, string>) {
  for (const [name, value] of Object.entries(fields)) await page.fill(`[name=${name}]`, value);
  await page.click("button");
  const result = page.locator("#result");
  return {
    underbust: Number(await result.getAttribute("data-underbust")),
    bust: Number(await result.getAttribute("data-bust")),
    text: await result.innerText(),
  };
}

const typed = await show({ underbust: "75", bust: "90" });
assert.ok(Math.abs(typed.underbust - 75) <= 2 && Math.abs(typed.bust - 90) <= 2, typed.text);

const labelled = await show({ size: "32A" });
assert.ok(Math.abs(labelled.underbust - 70) <= 2 && Math.abs(labelled.bust - 83) <= 2, labelled.text);
assert.match(labelled.text, /Size 32A/);

await page.selectOption("[name=system]", "US");
assert.match((await show({ size: "34DDD" })).text, /Size 34DDD \(US\)/);

// Clothed by default; declining the age question leaves it that way.
page.once("dialog", (dialog) => dialog.dismiss());
await page.click("#unclothed");
assert.equal(await page.isChecked("#unclothed"), false);

await page.goto(new URL("review.html", page.url()).href);
await page.waitForFunction(() => document.querySelector("#result")!.textContent!.includes("reviewed"));
await page.click("button[value=wrong]");
assert.match(await page.locator("#result").innerText(), /1 of 154 reviewed/);

assert.deepEqual(errors, []);
await close();
console.log("e2e passed");
