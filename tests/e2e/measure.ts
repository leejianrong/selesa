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
assert.ok(Math.abs(labelled.underbust - 32 * 2.54) <= 2 && Math.abs(labelled.bust - 33 * 2.54) <= 2, labelled.text);
assert.match(labelled.text, /Size 32A/);

assert.deepEqual(errors, []);
await close();
console.log("e2e passed");
