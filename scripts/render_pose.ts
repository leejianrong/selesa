/**
 * Renders bodies in every pose, clothed: a row for each body and garment, a
 * column for each pose. `node scripts/render_pose.ts` writes the sheets for
 * review to docs/img/pose-sheet*.png; `node scripts/render_pose.ts out full
 * 34DD:soft 38G:camisole` writes other rows elsewhere, framed to the whole body
 * ("full") or the trunk ("near"), from the front, three-quarter and side.
 */
import { loadModel } from "../src/model/load-node.ts";
import { defaultShape } from "../src/model/body.ts";
import { braCover } from "../src/model/bra.ts";
import { clothingCover } from "../src/model/clothing.ts";
import { drape } from "../src/model/drape.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { gusset, pose, poseDrape, POSE_NAMES, POSES, type PoseName, skinned, underlay } from "../src/model/pose.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { type Cut, type StyleName, STYLES } from "../src/model/styles.ts";
import { openApp } from "./serve.ts";

const model = loadModel();
const shorts = Array.from(clothingCover(model, { top: false }));
const views = [["-front", 0], ["", Math.PI / 4.5], ["-side", Math.PI / 2], ["-back", Math.PI]] as const;
// Height looked at, distance away, and the part of the screen kept.
const frames = {
  full: { height: 0, distance: 3.9, clip: { x: 275, y: 40, width: 350, height: 820 } },
  groin: { height: 0.1, distance: 1.5, clip: { x: 200, y: 250, width: 500, height: 400 } },
  seat: { height: 0.05, distance: 1.1, clip: { x: 250, y: 250, width: 400, height: 400 } },
  hips: { height: 0.14, distance: 1.9, clip: { x: 250, y: 220, width: 400, height: 400 } },
  near: { height: 0.25, distance: 2.6, clip: { x: 250, y: 150, width: 400, height: 560 } },
};
/** What the columns show: a pose, and how rounded the shoulders are. */
type Column = { name: PoseName; posture: number; label: string; step?: number; leap?: { crouch: number; air: number } };
const posing: Column[] = POSE_NAMES.map((name) => ({ name, posture: 0, label: POSES[name] }));
/** With MOTION=1: two moments of the walk and three of the jump (a crouch, mid-air, the top), as the app plays them. */
const moving: Column[] = [
  { name: "standing", posture: 0, label: "Walk, a quarter", step: 0.15 }, { name: "standing", posture: 0, label: "Walk, three quarters", step: 0.65 },
  { name: "standing", posture: 0, label: "Jump, crouch", leap: { crouch: 0.05, air: 0 } }, { name: "standing", posture: 0, label: "Jump, rising", leap: { crouch: 0, air: 0.5 } },
  { name: "standing", posture: 0, label: "Jump, top", leap: { crouch: 0, air: 1 } },
];
const slouching: Column[] = ([["standing", 0], ["standing", 0.5], ["standing", 1], ["relaxed", 1], ["hips", 1]] as const)
  .map(([name, posture]) => ({ name, posture, label: `${POSES[name]}, ${["upright", "half rounded", "rounded"][posture * 2]}` }));
const sheetRows: [string, "full" | "near" | "hips" | "seat" | "groin", string[], Column[]?][] = [
  ["docs/img/pose-sheet", "full", ["34C:none", "34DD:soft", "30A:triangle", "38G:camisole"]],
  ["docs/img/pose-sheet-near", "near", ["34B:plunge", "34DD:bandeau", "38G:soft", "48J:bodysuit", "34F:bralette"]],
  ["docs/img/pose-sheet-posture", "full", ["34C:none", "34DD:soft", "30A:triangle", "38G:camisole", "34F:bralette"], slouching],
];
const [out, framed, ...rows] = process.argv.slice(2);
const sheets: typeof sheetRows = out ? [[out, framed as "full" | "near" | "hips" | "seat" | "groin", rows, process.env.MOTION ? moving : posing]] : sheetRows;

const { page, errors, close } = await openApp({ width: 900, height: 900 });
await page.addStyleTag({ content: "form { opacity: 0 }" });
await page.waitForTimeout(800); // the app's own first body
for (const [path, framing, wanted, columns = posing] of sheets) {
  const { height, distance, clip } = frames[framing];
  const cells = views.map(() => [] as string[]);
  for (const row of wanted) {
    const [, band, cup, garment, sag] = /^(\d+)([A-J]+):(\w+)(?:@([\d.]+))?$/.exec(row)!;
    const base = defaultShape();
    const want = sizeToCm(Number(band), cup);
    base.weight = buildFor(want);
    if (sag) base.form.sag = Number(sag);
    const { shape, positions } = solve(model, want, undefined, base);
    const joints = new Float32Array(model.manifest.rig.bones.length * 3);
    model.blend(shape, undefined, joints);
    const style = garment === "none" ? null : (garment as StyleName);
    const worn = style && wear(model, positions, model.blend(ribcageShape(shape)), STYLES[style]);
    const at = worn ? worn.positions : positions;
    const cover = worn && Array.from(braCover(model, at, worn.cups, STYLES[style!]));
    const bottom = style !== null && (STYLES[style] as Cut).bottom === true;
    const fabric = bottom ? drape(model, at, worn!.cups, style!) : null;
    for (const { name, posture, label, step, leap } of columns) {
      const posed = pose(model, at, joints, name, posture, step, leap);
      const body = Array.from(posed ? skinned(model, at, posed) : at);
      const made = fabric && (posed ? poseDrape(model, at, posed, fabric) : fabric);
      // Typed arrays do not cross into the page as they are.
      const plain = made && { ...made, positions: Array.from(made.positions), indices: Array.from(made.indices), lace: Array.from(made.lace), place: Array.from(made.place ?? made.positions) };
      const below = !bottom ? shorts : Array.from(posed ? underlay(model, at, fabric!) : gusset(model, at));
      for (const [i, [, angle]] of views.entries()) {
        // Seen from the side the arms hide the breasts, so that view leaves the body to the torso.
        const torso = new Set(model.torsoVertices);
        const shown = angle === Math.PI / 2 ? body.map((value, k) => (torso.has(Math.floor(k / 3)) ? value : NaN)) : body;
        await page.evaluate(([p, a, bra, below, style, height, distance, made]) => {
          const app = (window as any).selesa;
          app.show(new Float32Array(p));
          app.setBra(bra && { cover: new Float32Array(bra), below: new Float32Array(below), colour: "#5d4a86", style, drape: made && { ...made, positions: new Float32Array(made.positions), place: new Float32Array(made.place), indices: new Uint32Array(made.indices), lace: new Float32Array(made.lace) } });
          app.view(a, height, distance);
        }, [shown, angle, cover, below, style, height, distance, plain] as const);
        await page.waitForTimeout(120);
        const png = (await page.screenshot({ clip })).toString("base64");
        cells[i].push(`<figure><img src="data:image/png;base64,${png}"><figcaption>${band}${cup} ${style ?? "top and shorts"}${sag ? ` sag ${sag}` : ""}<br>${label}</figcaption></figure>`);
      }
    }
  }
  const sheet = await page.context().browser()!.newPage();
  const wide = Math.round(clip.width * 0.8);
  await sheet.setViewportSize({ width: wide * columns.length, height: 100 });
  for (const [i, [suffix]] of views.entries()) {
    await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${columns.length},${wide}px);font:14px sans-serif}
      figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:8px;top:6px}</style>${cells[i].join("")}`);
    await sheet.screenshot({ path: `${path}${suffix}.png`, fullPage: true });
  }
  await sheet.close();
}
// Hiding the arms leaves three.js no bounding sphere, which it reports and does not need.
const failed = errors.filter((e) => !e.includes("Computed radius is NaN"));
if (failed.length) throw new Error(failed.join("\n"));
await close();
