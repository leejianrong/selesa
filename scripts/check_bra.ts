/**
 * Puts every style on every size, and on each shape preset across the sizes, and
 * reports any nipple left bare or breast crossing itself, with how far the volume
 * moved: `make bra-check`, or `node scripts/check_bra.ts plunge` for one style.
 * It takes about a quarter of an hour a style.
 */
import { defaultShape } from "../src/model/body.ts";
import { braCover, insideBra } from "../src/model/bra.ts";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { loadModel } from "../src/model/load-node.ts";
import { nippleOf, ribcageShape, sideVolumes } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { BANDS, sizeToCm, UK_CUPS } from "../src/model/sizes.ts";
import { drape } from "../src/model/drape.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { ALWAYS_COVERED, type Cut, STYLE_NAMES, type StyleName, STYLES } from "../src/model/styles.ts";

const model = loadModel();
const triangles = breastTriangles(model);
const styles = process.argv.length > 2 ? (process.argv.slice(2) as StyleName[]) : STYLE_NAMES;
const bodies = [
  ...BANDS.flatMap((band) => UK_CUPS.map((cup) => [band, cup, "", {}] as const)),
  ...Object.entries(PRESETS).flatMap(([name, form]) =>
    BANDS.flatMap((band) => ["AA", "C", "E", "G", "J"].map((cup) => [band, cup, name, form] as const))),
];

const tallies = styles.map((name) => ({ name, bare: [] as string[], crossing: [] as string[], lowest: 1, highest: 1 }));
for (const [band, cup, preset, form] of bodies) {
  const base = defaultShape();
  Object.assign(base.form, form);
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  const flat = model.blend(ribcageShape(shape));
  const before = sideVolumes(model, positions, flat)[0];
  const label = `${band}${cup}${preset && ` ${preset}`}`;
  for (const tally of tallies) {
    const style = STYLES[tally.name];
    const worn = wear(model, positions, flat, style);
    const cover = braCover(model, worn.positions, worn.cups, style);
    const at = worn.positions;
    const fabric = (style as Cut).bottom ? drape(model, at, worn.cups, tally.name).positions : null;
    const hidden = (v: number) => {
      if (!fabric) return insideBra(cover, v, style) > 0.004;
      for (let i = 0; i < fabric.length; i += 3) {
        if (Math.hypot(fabric[i] - at[v * 3], fabric[i + 1] - at[v * 3 + 1], fabric[i + 2] - at[v * 3 + 2]) < 0.009) return true;
      }
      return false;
    };
    for (const side of [1, -1] as const) {
      const [x, y, z] = nippleOf(model, at, side);
      const bare = model.torsoVertices.some((v) =>
        Math.hypot(at[v * 3] - x, at[v * 3 + 1] - y, at[v * 3 + 2] - z) < ALWAYS_COVERED - 0.005 && !hidden(v));
      if (bare) tally.bare.push(label);
    }
    const crossed = selfIntersections(at, triangles);
    if (crossed) tally.crossing.push(`${label} (${crossed})`);
    const volume = sideVolumes(model, at, flat)[0] / before;
    tally.lowest = Math.min(tally.lowest, volume);
    tally.highest = Math.max(tally.highest, volume);
  }
}
for (const { name, bare, crossing, lowest, highest } of tallies) {
  console.log(`${name}: ${bodies.length} bodies, volume ${lowest.toFixed(2)} to ${highest.toFixed(2)} of unworn`);
  console.log(`  bare nipple: ${bare.join(", ") || "none"}`);
  console.log(`  crossing: ${crossing.length ? `${crossing.length}: ${crossing.join(", ")}` : "none"}`);
}
