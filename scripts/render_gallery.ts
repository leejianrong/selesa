/**
 * Draws each set's picture for the gallery list to public/gallery/<style>.png,
 * from the built site (run `npm run build` first, and `scripts/bake_gallery.ts` before that).
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { STYLES, type StyleName } from "../src/model/styles.ts";

const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 320, height: 320 }, deviceScaleFactor: 2 });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
for (const name of (Object.keys(STYLES) as StyleName[]).filter((n) => STYLES[n].kind !== "bra")) {
  await page.goto(`${server.resolvedUrls!.local[0]}gallery.html?card&name=${name}`);
  await page.waitForSelector(`#stage[data-ready=${name}]`);
  await page.screenshot({ path: `public/gallery/${name}.png`, omitBackground: true });
  console.log(name);
}
await browser.close();
await server.close();
if (errors.length) throw new Error(errors.join("\n"));
