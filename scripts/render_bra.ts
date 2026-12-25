/**
 * Renders each body without a bra and in every style, clothed, to
 * docs/img/bra-sheet-front.png, bra-sheet.png (three-quarter) and
 * bra-sheet-side.png. `node scripts/render_bra.ts out 34B 38G` writes elsewhere
 * (out-front.png and so on) and only those bodies. A name with "bikini" or
 * "lingerie" in it gives those sets instead of the bras.
 */
import { loadModel } from "../src/model/load-node.ts";
import { defaultShape } from "../src/model/body.ts";
import { braCover } from "../src/model/bra.ts";
import { drape } from "../src/model/drape.ts";
import { clothingCover } from "../src/model/clothing.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { type Cut, STYLE_NAMES, STYLES } from "../src/model/styles.ts";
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

// Seen from the side the arms hide the breasts, so that view leaves the body to the torso.
const torso = new Set(model.torsoVertices);
const armless = (positions: number[]) => positions.map((value, i) => (torso.has(Math.floor(i / 3)) ? value : NaN));
const [out = "docs/img/bra-sheet", ...only] = process.argv.slice(2);
// Bikinis and lingerie are sheets of their own, framed to take in the briefs.
const kind = (["bikini", "lingerie"] as const).find((k) => out.includes(k)) ?? "bra";
const names = STYLE_NAMES.filter((name) => STYLES[name].kind === kind);
const set = kind !== "bra";
const nothing = shorts.map(() => -0.01);
const views = [["-front", 0], ["", Math.PI / 4.5], ["-side", Math.PI / 2]] as const;
const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.addStyleTag({ content: "form { opacity: 0 }" });
await page.waitForTimeout(800); // the app's own first body
const sheets = views.map(() => [] as string[]);
for (const [label, band, cup, form] of bodies) {
  if (only.length && !only.includes(label)) continue;
  const base = defaultShape();
  Object.assign(base.form, form);
  base.weight = buildFor(sizeToCm(band, cup));
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  const flat = model.blend(ribcageShape(shape));
  const fitted = names.map((name) => {
    const worn = wear(model, positions, flat, STYLES[name]);
    const cover = Array.from(braCover(model, worn.positions, worn.cups, STYLES[name]));
    const made = (STYLES[name] as Cut).bottom ? drape(model, worn.positions, worn.cups, name) : null;
    // Typed arrays do not cross into the page as they are.
    const plain = made && { ...made, positions: Array.from(made.positions), indices: Array.from(made.indices), lace: Array.from(made.lace) };
    return [STYLES[name].label, Array.from(worn.positions), cover, name, plain] as const;
  });
  const states = [["No bra", Array.from(positions), null, null, null] as const, ...fitted];
  for (const [i, [, angle]] of views.entries()) {
    for (const [state, body, bra, style, made] of states) {
      await page.evaluate(([p, a, bra, below, style, height, distance, made]) => {
        const app = (window as any).selesa;
        app.show(new Float32Array(p));
        app.setBra(bra && { cover: new Float32Array(bra), below: new Float32Array(below), colour: "#5d4a86", style, drape: made && { ...made, positions: new Float32Array(made.positions), indices: new Uint32Array(made.indices), lace: new Float32Array(made.lace) } });
        app.view(a, height, distance);
      }, [angle === Math.PI / 2 ? armless(body) : body, angle, bra, set ? nothing : shorts, style, set ? 0.22 : 0.41, set ? 2.9 : 1.95, made] as const);
      await page.waitForTimeout(150);
      const png = (await page.screenshot({ clip: { x: 250, y: set ? 180 : 250, width: 400, height: set ? 540 : 400 } })).toString("base64");
      sheets[i].push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${label}, ${state}</figcaption></figure>`);
    }
  }
}
const columns = names.length + 1;
await page.setViewportSize({ width: 300 * columns, height: 100 });
for (const [i, [suffix]] of views.entries()) {
  await page.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns},300px);font:14px sans-serif}
    figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>${sheets[i].join("")}`);
  await page.screenshot({ path: `${out}${suffix}.png`, fullPage: true });
}
// Hiding the arms leaves three.js no bounding sphere, which it reports and does not need.
const failed = errors.filter((e) => !e.includes("Computed radius is NaN"));
if (failed.length) throw new Error(failed.join("\n"));
await close();
