/**
 * Review sheet for R1: candidate skin tones under three lighting setups, clothed
 * (a soft-cup bra and shorts, 34C). Writes docs/img/skin-sheet-front.png and
 * skin-sheet.png (three-quarter). Changes no default: the looks are only set here.
 */
import { clothingCover } from "../src/model/clothing.ts";
import { loadModel } from "../src/model/load-node.ts";
import { braCover } from "../src/model/bra.ts";
import { defaultShape } from "../src/model/body.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { solve } from "../src/model/solver.ts";
import { wear } from "../src/model/softbody.ts";
import { DEFAULT_STYLE, STYLES } from "../src/model/styles.ts";
import { openApp } from "./serve.ts";

// Candidate tones, light to deep. Our own values, picked by eye; no outside scale is copied.
const TONES = ["#f6dfce", "#efcdb3", "#e3b595", "#d29f7c", "#bf8663", "#a56f4e", "#8a5a3e", "#6d4430", "#563424", "#3f2519"];
const LOOKS = {
  "A  Before (R1)": { sky: 0xffffff, ground: 0x6b625c, fill: 1.25, key: 1.9, keyColour: 0xffffff, keyAt: [1.8, 1.8, 1.3], rim: 0, rimColour: 0xffffff, roughness: 0.85, background: null },
  "B  Soft studio (now default)": { sky: 0xfff4ea, ground: 0xb08a70, fill: 1.0, key: 2.2, keyColour: 0xffe6cf, keyAt: [1.4, 2.2, 1.8], rim: 0.9, rimColour: 0xdfe9ff, roughness: 0.6, background: 0xe9e4df },
  "C  Runway": { sky: 0x9fb2d6, ground: 0x3a2a28, fill: 0.5, key: 3.0, keyColour: 0xfff0dc, keyAt: [0.6, 3.0, 1.6], rim: 2.2, rimColour: 0xbfd2ff, roughness: 0.55, background: 0x141218 },
};

const model = loadModel();
const shorts = Array.from(clothingCover(model, { top: false }));
const style = STYLES[DEFAULT_STYLE];
const base = defaultShape();
base.weight = buildFor(sizeToCm(34, "C"));
const { shape, positions } = solve(model, sizeToCm(34, "C"), undefined, base);
const worn = wear(model, positions, model.blend(ribcageShape(shape)), style);
const cover = Array.from(braCover(model, worn.positions, worn.cups, style));

const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.addStyleTag({ content: "form { opacity: 0 }" });
await page.waitForTimeout(800);
await page.evaluate(([p, c, below, name]) => {
  const app = (window as any).selesa;
  app.show(new Float32Array(p));
  app.setBra({ cover: new Float32Array(c), below: new Float32Array(below), colour: "#5d4a86", style: name });
}, [Array.from(worn.positions), cover, shorts, DEFAULT_STYLE] as const);

for (const [suffix, angle] of [["-front", 0], ["", Math.PI / 4.5]] as const) {
  const cells: string[] = [];
  for (const [look, set] of Object.entries(LOOKS)) {
    for (const [i, tone] of TONES.entries()) {
      await page.evaluate(([set, tone, angle]) => {
        const app = (window as any).selesa;
        app.setLook(set);
        app.setTone(tone);
        app.view(angle, 0.25, 2.7);
      }, [set, tone, angle] as const);
      await page.waitForTimeout(80);
      const png = (await page.screenshot({ clip: { x: 250, y: 180, width: 400, height: 540 } })).toString("base64");
      cells.push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${i === 0 ? look + " · " : ""}${i + 1} ${tone}</figcaption></figure>`);
    }
  }
  await page.setViewportSize({ width: 200 * TONES.length, height: 100 });
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${TONES.length},200px);font:11px sans-serif}
    figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:5px;top:4px;color:#888;white-space:nowrap}</style>${cells.join("")}`);
  await page.screenshot({ path: `docs/img/skin-sheet${suffix}.png`, fullPage: true });
  await page.goto(page.url()); // back to the app for the next view
  await page.waitForSelector("#result[data-bust]");
  await page.addStyleTag({ content: "form { opacity: 0 }" });
  await page.waitForTimeout(800);
  await page.evaluate(([p, c, below, name]) => {
    const app = (window as any).selesa;
    app.show(new Float32Array(p));
    app.setBra({ cover: new Float32Array(c), below: new Float32Array(below), colour: "#5d4a86", style: name });
  }, [Array.from(worn.positions), cover, shorts, DEFAULT_STYLE] as const);
  await page.setViewportSize({ width: 900, height: 900 });
}
if (errors.length) throw new Error(errors.join("\n"));
await close();
