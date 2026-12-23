/** Renders bodies without and with the bra, clothed, to docs/img/bra-sheet.png. */
import { loadModel } from "../src/model/load-node.ts";
import { defaultShape } from "../src/model/body.ts";
import { braCover } from "../src/model/bra.ts";
import { clothingCover } from "../src/model/clothing.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { openApp } from "./serve.ts";

const model = loadModel();
const shorts = Array.from(clothingCover(model, { top: false }));
const bodies = [
  ...([[30, "A"], [34, "B"], [34, "DD"], [38, "G"], [48, "J"]] as const).map(([b, c]) => [`${b}${c}`, b, c, {}] as const),
  ["34F, most sag", 34, "F", { sag: 0.7 }] as const,
  ["34D Teardrop", 34, "D", PRESETS.Teardrop] as const,
  ["34D Shallow", 34, "D", PRESETS.Shallow] as const,
];

const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.addStyleTag({ content: "form { opacity: 0 }" });
await page.waitForTimeout(800); // the app's own first body
const cells: string[] = [];
for (const [label, band, cup, form] of bodies) {
  const base = defaultShape();
  Object.assign(base.form, form);
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  const worn = wear(model, positions, model.blend(ribcageShape(shape)));
  const cover = Array.from(braCover(model, worn.positions, worn.cups));
  for (const angle of [0, Math.PI / 4.5]) {
    for (const [body, bra, state] of [[positions, null, "without"], [worn.positions, cover, "with the bra"]] as const) {
      await page.evaluate(([p, a, bra, below]) => {
        const app = (window as any).selesa;
        app.show(new Float32Array(p));
        app.setBra(bra && { cover: new Float32Array(bra), below: new Float32Array(below), colour: "#5d4a86" });
        app.view(a, 0.1, 1.9);
      }, [Array.from(body), angle, bra, shorts] as const);
      await page.waitForTimeout(150);
      const png = (await page.screenshot({ clip: { x: 250, y: 0, width: 400, height: 400 } })).toString("base64");
      cells.push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${label}, ${state}</figcaption></figure>`);
    }
  }
}
await page.setViewportSize({ width: 1200, height: 100 });
await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(4,300px);font:14px sans-serif}
  figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>${cells.join("")}`);
await page.screenshot({ path: "docs/img/bra-sheet.png", fullPage: true });
if (errors.length) throw new Error(errors.join("\n"));
await close();
