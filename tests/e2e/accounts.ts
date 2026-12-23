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
