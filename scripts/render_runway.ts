/**
 * Renders the runway page (R3), clothed, to look at: stills of the stage and close
 * up, and a clip of the show stepped frame by frame (so no frame is dropped).
 *   node scripts/render_runway.ts [outdir [seconds]]       default: docs/img, 40
 * The clip is written as OUT/runway.mp4 (needs ffmpeg) and is not for the repo.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";

const [out = "docs/img", seconds = "40"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
// Headless Chromium draws in software unless pointed at the graphics card (docs/LESSONS.md).
const browser = await chromium.launch({ args: ["--enable-features=Vulkan", "--use-angle=vulkan", "--disable-vulkan-surface", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(`${server.resolvedUrls!.local[0]}show.html`);
await page.waitForSelector("#status[data-ready]", { timeout: 240_000 });
// Pictures are of the stage, so the panel is hidden.
await page.addStyleTag({ content: "#cast { display: none }" });
await page.evaluate(() => (window as any).runway.camera.clearViewOffset());
const look = async (name: string, time: number) => {
  await page.evaluate((t) => (window as any).runway.at(t), time);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/runway-${name}.png` });
};
// One walker through each of the director's shots, then another walker's pose from every camera.
const { arrive } = await page.evaluate(() => (window as any).runway);
for (const [name, from] of [["1-wide", -7], ["2-front", -3.5], ["3-close", 0.5], ["4-side", 5], ["5-rear", 9.5]] as const) await look(`shot${name}`, arrive + from);
await page.evaluate(() => (window as any).runway.setMode("free"));
// The clip: the director's cut of the whole show from the first walker, stepped frame by frame so none is dropped.
await page.evaluate(() => (window as any).runway.setMode("director"));
const frames = Math.round(Number(seconds) * 30);
const dir = `${out}/runway-frames`;
mkdirSync(dir, { recursive: true });
const began = Date.now();
const first = await page.evaluate(() => (window as any).runway.first);
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => (window as any).runway.at(t), first + (i / 30) * 1.4); // the page's usual pace
  await page.screenshot({ path: `${dir}/f${String(i).padStart(4, "0")}.png` });
}
console.log(`stepped ${frames} frames in ${((Date.now() - began) / 1000).toFixed(1)} s`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", `${dir}/f%04d.png`, "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", `${out}/runway.mp4`]);
rmSync(dir, { recursive: true });
if (errors.length) console.log("page errors:", errors.join("\n"));
await browser.close();
await server.close();
