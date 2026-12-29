/**
 * Renders the runway page (R3), clothed, to look at: stills of the stage and close
 * up, and a clip of the show stepped frame by frame (so no frame is dropped).
 *   node scripts/render_runway.ts [outdir [seconds]]       default: docs/img, 12
 * The clip is written as OUT/runway.mp4 (needs ffmpeg) and is not for the repo.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";

const [out = "docs/img", seconds = "12"] = process.argv.slice(2);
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
// Pictures are of the stage, so the panel is hidden and the picture centred.
await page.addStyleTag({ content: "#cast { display: none }" });
await page.evaluate(() => (window as any).runway.camera.clearViewOffset());
const look = async (name: string, time: number, camera?: { at: number[]; to: number[] }) => {
  await page.evaluate(([t, c]) => {
    const r = (window as any).runway;
    r.at(t);
    if (c) { r.camera.position.set(...(c.at as [number, number, number])); r.orbit.target.set(...(c.to as [number, number, number])); r.orbit.update(); }
  }, [time, camera] as const);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/runway-${name}.png` });
};
await look("stage", 9);
for (const [name, time] of [["near1", 4], ["near2", 8.3], ["near3", 12.5], ["near4", 16.7], ["near5", 20.9]] as const) {
  await look(name, time, { at: [1.1, 1.25, 4.4], to: [0, 0.95, 2.3] });
}
// The clip: the camera eases in from the stage view to a closer one while the show plays.
const frames = Math.round(Number(seconds) * 30);
const dir = `${out}/runway-frames`;
mkdirSync(dir, { recursive: true });
await page.evaluate(() => { const r = (window as any).runway; r.camera.position.set(2.9, 1.55, 8.2); r.orbit.target.set(0, 0.95, -1.6); r.orbit.update(); });
const began = Date.now();
for (let i = 0; i < frames; i++) {
  const k = i / frames;
  await page.evaluate(([t, k]) => {
    const r = (window as any).runway;
    r.at(t);
    const e = k * k * (3 - 2 * k);
    r.camera.position.set(2.9 - 1.5 * e, 1.55 - 0.2 * e, 8.2 - 3.0 * e);
    r.orbit.target.set(0, 0.95, -1.6 + 3.2 * e);
    r.orbit.update();
  }, [3 + i / 30, k] as const);
  await page.screenshot({ path: `${dir}/f${String(i).padStart(4, "0")}.png` });
}
console.log(`stepped ${frames} frames in ${((Date.now() - began) / 1000).toFixed(1)} s`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", `${dir}/f%04d.png`, "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", `${out}/runway.mp4`]);
rmSync(dir, { recursive: true });
if (errors.length) console.log("page errors:", errors.join("\n"));
await browser.close();
await server.close();
