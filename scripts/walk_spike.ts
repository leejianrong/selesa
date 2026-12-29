/**
 * R2 spike: the same walk loop (34C, triangle bikini, soft studio lighting) taken two ways.
 *   node scripts/walk_spike.ts export OUT   writes each frame's meshes (OUT/fNN.json and .bin) for Blender
 *   node scripts/walk_spike.ts browser OUT  draws the loop in headless Chromium on the graphics card:
 *                                           live (canvas recording, as a user could) and frame by frame (PNGs)
 * Clothed only. `scripts/walk_blender.py` renders what `export` writes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";

const [mode, out = "walk"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const W = 1280, H = 720;
const server = await preview({ preview: { port: 0 }, logLevel: "warn" });
// Headless Chromium draws in software unless it is pointed at the graphics card (docs/LESSONS.md).
const browser = await chromium.launch({ args: ["--enable-features=Vulkan", "--use-angle=vulkan", "--disable-vulkan-surface", "--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(server.resolvedUrls!.local[0]);
await page.waitForSelector("#result[data-bust]");
const renderer = await page.evaluate(() => {
  const gl = document.createElement("canvas").getContext("webgl2")!;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
});
console.log("renderer:", renderer);
await page.selectOption("[name=view]", "full");
await page.check("[name=bra]");
await page.selectOption("[name=braStyle]", "triangle");
const started = Date.now();
await page.selectOption("[name=motion]", "walk");
await page.waitForSelector("#result[data-motion=playing]", { timeout: 180_000 });
console.log(`loop worked out in ${((Date.now() - started) / 1000).toFixed(1)} s`);
await page.addStyleTag({ content: "form, #working { opacity: 0 !important; pointer-events: none }" });
const frames: number = await page.evaluate(() => (window as any).selesa.frames());
const look = { angle: 0.5, height: 0.0, distance: 4.3 };
await page.evaluate(([a, h, d]) => { const s = (window as any).selesa; s.hold(); s.setLook(); s.view(a, h, d); }, [look.angle, look.height, look.distance] as const);

if (mode === "export") {
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    const snap = await page.evaluate((i) => (window as any).selesa.snapshot(i), i);
    const chunks: Buffer[] = [];
    let offset = 0;
    const take = (b64: string) => { const b = Buffer.from(b64, "base64"); chunks.push(b); const at = offset; offset += b.length; return [at, b.length]; };
    const parts = snap.parts.map((p: any) => ({ name: p.name, position: take(p.position), normal: take(p.normal), index: take(p.index) }));
    const cover = take(snap.cover);
    writeFileSync(`${out}/f${String(i).padStart(2, "0")}.json`, JSON.stringify({ parts, cover }));
    writeFileSync(`${out}/f${String(i).padStart(2, "0")}.bin`, Buffer.concat(chunks));
  }
  writeFileSync(`${out}/walk.json`, JSON.stringify({ frames, fps: 30, look, width: W, height: H }));
  console.log(`exported ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
} else {
  // Frame by frame: what a deterministic render of the loop costs in the browser.
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    await page.evaluate((i) => (window as any).selesa.frame(i), i);
    await page.screenshot({ path: `${out}/b${String(i).padStart(2, "0")}.png` });
  }
  const stepped = (Date.now() - t0) / 1000;
  console.log(`stepped: ${frames} frames in ${stepped.toFixed(2)} s (${((stepped / frames) * 1000).toFixed(0)} ms a frame, with a PNG each)`);
  // Live: the page's own loop, recorded off the canvas for 6 s, as a person could with the app.
  const live = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>("#view")!;
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 8_000_000 });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    // Play the loop the way the app does: by the clock.
    const s = (window as any).selesa;
    let on = true, drawn = 0;
    const t0 = performance.now();
    const tick = () => { if (!on) return; s.frame(Math.floor(((performance.now() - t0) / 1000) * 30) % s.frames()); drawn++; requestAnimationFrame(tick); };
    recorder.start();
    tick();
    await new Promise((done) => setTimeout(done, 6000));
    on = false;
    const stopped = new Promise((done) => (recorder.onstop = done));
    recorder.stop();
    await stopped;
    const blob = new Blob(parts, { type: "video/webm" });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = "";
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { drawn, seconds: (performance.now() - t0) / 1000, data: btoa(text) };
  });
  writeFileSync(`${out}/live.webm`, Buffer.from(live.data, "base64"));
  console.log(`live: ${live.drawn} draws in ${live.seconds.toFixed(1)} s (${(live.drawn / live.seconds).toFixed(0)} fps), live.webm ${(Buffer.from(live.data, "base64").length / 1e6).toFixed(2)} MB`);
}
if (errors.length) console.log("page errors:", errors.join("\n"));
await browser.close();
await server.close();
