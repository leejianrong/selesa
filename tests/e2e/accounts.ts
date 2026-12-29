/** The hosted app in a real browser: an account keeps a body and a design. */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { chromium } from "playwright";
import { createApp } from "../../server/app.ts";
import { readConfig } from "../../server/config.ts";

const PORT = 4178;
const dataDir = mkdtempSync(join(tmpdir(), "selesa-"));
const { app, close } = await createApp(readConfig({ DATA_DIR: dataDir }, PORT), "dist");
const server = serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("dialog", (dialog) => dialog.accept());
const password = "correct horse battery";

await page.goto(`http://localhost:${PORT}`);
await page.waitForSelector("#result[data-bust]");
// The bra's worker runs under the server's content policy.
await page.check("[name=bra]");
await page.waitForSelector("#result[data-worn]", { timeout: 60_000 });
await page.uncheck("[name=bra]");
await page.click("text=Sign in");
await page.click("text=Create an account");
await page.fill("#credentials [name=name]", "Ada");
await page.fill("#credentials [name=email]", "ada@example.com");
await page.fill("#credentials [name=password]", password);
await page.check("#credentials [type=checkbox]");
await page.click("#submit-credentials");
await page.waitForSelector("#signed-in:visible");
await page.click("#close-account");

await page.selectOption("[name=cup]", "F");
await page.click("#open-account");
await page.fill("#save-body [name=name]", "Summer <b>");
await page.click("#save-body button");
await page.waitForSelector("#body-list >> text=Summer <b>");
await page.click("#close-account");
await page.selectOption("[name=cup]", "A");

// Signed out and in again, the body is still there and reopens.
await page.click("#open-account");
await page.click("#sign-out");
await page.waitForSelector("#signed-out:visible");
await page.fill("#credentials [name=email]", "ada@example.com");
await page.fill("#credentials [name=password]", password);
await page.click("#submit-credentials");
await page.click("#body-list >> text=Open");
assert.equal(await page.inputValue("[name=cup]"), "F");

await page.click("#open-account");
await page.check("#designer");
const image = join(dataDir, "design.png");
writeFileSync(image, await page.locator("#view").screenshot());
await page.fill("#upload-design [name=name]", "Balcony");
await page.setInputFiles("#upload-design [name=file]", image);
await page.click("#upload-design button");
await page.waitForFunction(() => document.querySelector<HTMLImageElement>("#design-list img")?.naturalWidth);
// The artwork goes on the bra, and how it was laid out is kept with the design.
await page.click("#design-list >> text=Try on");
await page.waitForSelector("#result[data-printed][data-worn]", { timeout: 60_000 });
assert.equal(await page.isChecked("[name=bra]"), true);
const view = () => page.locator("#view").screenshot();
// A design goes on its own kind of garment only. This one is a bra.
// (Asked of the option itself: Playwright's isDisabled answers for the whole list.)
const offered = (style: string) => page.$eval(`[name=braStyle] option[value="${style}"]`, (o) => !(o as HTMLOptionElement).disabled);
assert.equal(await offered("triangle"), false);
assert.equal(await offered("bralette"), false);
// It is printed on every bra: how it is laid out shows on each.
for (const style of ["plunge", "balconette", "sports", "soft"]) {
  await page.selectOption("[name=braStyle]", style);
  await page.waitForSelector(`#result[data-worn=${style}]`, { timeout: 60_000 });
  await page.check("[name=artRepeat]");
  const all = await view();
  await page.uncheck("[name=artRepeat]");
  assert.ok(!(await view()).equals(all), style);
}
// Without the artwork every style is offered again, and each other kind takes its own.
await page.click("#remove-artwork");
assert.equal(await offered("triangle"), true);
for (const [kind, style] of [["Bikini", "triangle"], ["Lingerie", "bralette"]]) {
  await page.click("#open-account");
  await page.fill("#upload-design [name=name]", kind);
  await page.selectOption("#upload-design [name=kind]", { label: kind });
  await page.setInputFiles("#upload-design [name=file]", image);
  await page.click("#upload-design button");
  await page.locator("#design-list li", { hasText: kind }).getByRole("button", { name: "Try on" }).click();
  await page.waitForSelector(`#result[data-printed][data-worn=${style}]`, { timeout: 60_000 });
  await page.check("[name=artRepeat]");
  const all = await view();
  await page.uncheck("[name=artRepeat]");
  assert.ok(!(await view()).equals(all), style);
  await page.click("#remove-artwork");
}
await page.click("#open-account");
await page.locator("#design-list li", { hasText: "Balcony" }).getByRole("button", { name: "Try on" }).click();
await page.waitForSelector("#result[data-printed][data-worn=soft]", { timeout: 60_000 });
const saved = page.waitForResponse((r) => r.request().method() === "PATCH" && r.ok());
await page.fill("[name=artSize]", "14");
await saved;
await page.reload();
await page.waitForSelector("#result[data-bust]");
await page.click("text=My account");
await page.locator("#design-list li", { hasText: "Balcony" }).getByRole("button", { name: "Try on" }).click();
assert.equal(await page.inputValue("[name=artSize]"), "14");
assert.equal(await page.isChecked("[name=artRepeat]"), false);
// D1: artwork can go on one part, be moved, turned and mirrored, and the placement is kept with the design.
await page.uncheck("[name=artRepeat]");
const plain = await view();
for (const [name, value] of [["artX", "6"], ["artY", "-4"], ["artTurn", "40"]]) {
  await page.fill(`[name=${name}]`, value);
  assert.ok(!(await view()).equals(plain), `${name} moves the artwork`);
  await page.fill(`[name=${name}]`, "0");
}
await page.check("[name=artMirror]");
await page.fill("[name=artTurn]", "40");
const turned = await view();
await page.uncheck("[name=artMirror]");
assert.ok(!(await view()).equals(turned), "mirror changes the other cup");
await page.fill("[name=artTurn]", "0");
const onePart = page.waitForResponse((r) => r.request().method() === "PATCH" && r.ok());
await page.selectOption("[name=artPart]", "band");
await onePart;
assert.ok(!(await view()).equals(plain), "on the band only is not on the cups");
assert.match(await page.textContent("#artwork-worn") ?? "", /band: Balcony/);
await page.fill("[name=artX]", "5");
await page.reload();
await page.waitForSelector("#result[data-bust]");
await page.click("text=My account");
await page.locator("#design-list li", { hasText: "Balcony" }).getByRole("button", { name: "Try on" }).click();
assert.equal(await page.inputValue("[name=artPart]"), "band");
assert.equal(await page.inputValue("[name=artX]"), "5");
// D2: a look keeps the body and the artwork worn, in a collection, and reopens the same.
await page.click("#open-account");
await page.selectOption("[name=cup]", "D").catch(() => {});
await page.fill("#save-look [name=name]", "Evening");
await page.fill("#save-look [name=collection]", "Show");
await page.click("#save-look button");
await page.waitForSelector("#look-list h4:text('Show')");
await page.click("#close-account");
await page.click("#remove-artwork");
await page.selectOption("[name=cup]", "A");
await page.click("#open-account");
await page.locator("#look-list li", { hasText: "Evening" }).getByRole("button", { name: "Open" }).click();
await page.waitForSelector("#artwork-worn >> text=band: Balcony", { timeout: 60_000 });
assert.equal(await page.inputValue("[name=cup]"), "D");
// Pictures are of the clothed body, a sheet of four views, and are refused unclothed.
const pictures = page.waitForEvent("download");
await page.click("#pictures");
assert.equal((await pictures).suggestedFilename(), "selesa-look.png");
await page.click("summary:text-is('Body')");
await page.check("#unclothed");
await page.click("#pictures");
assert.match((await page.textContent("#pictures-note")) ?? "", /clothed body only/);
await page.uncheck("#unclothed");
// Signing out takes the artwork off the screen.
await page.click("#open-account");
await page.click("#sign-out");
await page.waitForSelector("#signed-out:visible");
assert.equal(await page.isVisible("#artwork"), false);
assert.equal(await page.getAttribute("#result", "data-printed"), null);
await page.fill("#credentials [name=email]", "ada@example.com");
await page.fill("#credentials [name=password]", password);
await page.click("#submit-credentials");
await page.waitForSelector("#signed-in:visible");
await page.screenshot({ path: "runs/account.png" });

await page.click("text=Delete account");
await page.fill("#delete-account [name=password]", password);
await page.click("#delete-account button");
await page.waitForSelector("#signed-out:visible");

assert.deepEqual(errors, []);
await browser.close();
server.close();
await close();
rmSync(dataDir, { recursive: true, force: true });
console.log("accounts e2e passed");
