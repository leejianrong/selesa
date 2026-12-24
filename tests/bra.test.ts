import { describe, expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { braCover, insideBra } from "../src/model/bra.ts";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { clothingCover } from "../src/model/clothing.ts";
import { loadModel } from "../src/model/load-node.ts";
import { nippleOf, projection, ribcageShape, sideVolumes } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { ALWAYS_COVERED, STYLE_NAMES, type StyleName, STYLES } from "../src/model/styles.ts";

const model = loadModel();

function solved(band: number, cup: string, form: object = {}) {
  const base = defaultShape();
  Object.assign(base.form, form);
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  return { positions, flat: model.blend(ribcageShape(shape)) };
}

/** A body with a style on, and what the checks look at. */
function fitted(body: ReturnType<typeof solved>, name: StyleName) {
  const worn = wear(model, body.positions, body.flat, STYLES[name]);
  const cover = braCover(model, worn.positions, worn.cups, STYLES[name]);
  const [x, y] = nippleOf(model, worn.positions, 1);
  return { positions: worn.positions, cover, x, y, out: projection(model, worn.positions, body.flat) };
}

const bodies = [
  [28, "AA", {}], [34, "C", {}], [38, "G", {}], [48, "J", {}], [34, "F", { sag: 0.7 }],
  ...Object.values(PRESETS).map((form) => [34, "D", form] as const),
] as const;

describe.each(STYLE_NAMES)("the %s bra", (name) => {
  for (const [band, cup, form] of bodies) {
    test(`covers both nipples and stays off the head on ${band}${cup} ${JSON.stringify(form)}`, () => {
      const { positions, cover } = fitted(solved(band, cup, form), name);
      for (const side of [1, -1] as const) {
        const [nx, ny, nz] = nippleOf(model, positions, side);
        const near = model.torsoVertices.filter((v) =>
          Math.hypot(positions[v * 3] - nx, positions[v * 3 + 1] - ny, positions[v * 3 + 2] - nz) < ALWAYS_COVERED - 0.005);
        expect(near.length).toBeGreaterThan(3);
        for (const v of near) expect(insideBra(cover, v, STYLES[name])).toBeGreaterThan(0.004);
      }
      const neck = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.22;
      for (const v of model.torsoVertices) if (model.base[v * 3 + 1] > neck) expect(insideBra(cover, v, STYLES[name])).toBeLessThanOrEqual(0);
    }, 30_000);
  }
});

/** What makes each style the style it says it is. A new style adds its own here. */
const CHECKS: Record<StyleName, (it: ReturnType<typeof fitted>, soft: ReturnType<typeof fitted>) => void> = {
  soft: () => {},
  // Higher than the soft cup, and closer together.
  plunge: (it, soft) => {
    expect(it.y - soft.y).toBeGreaterThan(0.01);
    expect(soft.x - it.x).toBeGreaterThan(0.01);
  },
  // The highest lift of any, without moving inwards as a plunge does.
  balconette: (it, soft) => {
    expect(it.y - soft.y).toBeGreaterThan(0.015);
    expect(Math.abs(soft.x - it.x)).toBeLessThan(0.01);
  },
  // Held flatter against the chest.
  sports: (it, soft) => expect(soft.out - it.out).toBeGreaterThan(0.3),
  // Hardly lifted: lower than the soft cup.
  triangle: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  // Strapless: nothing above the breasts.
  bandeau: (it) => {
    const shoulder = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.14;
    for (const v of model.torsoVertices) if (model.base[v * 3 + 1] > shoulder) expect(insideBra(it.cover, v, STYLES.bandeau)).toBeLessThanOrEqual(0);
  },
};

describe.each(["triangle", "bandeau"] as const)("the %s bikini's briefs", (name) => {
  test("cover what the shorts cover between and above the legs", () => {
    const { cover } = fitted(solved(34, "C"), name);
    const { base, torsoVertices } = model;
    const shorts = clothingCover(model, { top: false });
    const crotch = Math.min(...torsoVertices.filter((v) => Math.abs(base[v * 3]) < 0.001).map((v) => base[v * 3 + 1]));
    const covered = torsoVertices.filter((v) => Math.abs(base[v * 3]) < 0.04 && base[v * 3 + 1] >= crotch - 0.005 && base[v * 3 + 1] < crotch + 0.1);
    expect(covered.length).toBeGreaterThan(20);
    for (const v of covered) {
      expect(shorts[v]).toBeGreaterThan(0);
      expect(insideBra(cover, v, STYLES[name])).toBeGreaterThan(0.004);
    }
  }, 30_000);
});

// These folded through themselves before the cup's movement was evened out.
describe("on a large breast", () => {
  const triangles = breastTriangles(model);
  const folded: [StyleName, number, string, string?][] = [
    ["soft", 28, "J"], ["soft", 30, "J", "Teardrop"], ["soft", 42, "J", "Narrow"],
    ["plunge", 28, "J"], ["balconette", 28, "J", "Relaxed"], ["sports", 28, "J", "Relaxed"],
  ];
  for (const [name, band, cup, preset] of folded) {
    test(`the ${name} bra does not cross on ${band}${cup} ${preset ?? ""}`, () => {
      const { positions } = fitted(solved(band, cup, preset ? PRESETS[preset] : {}), name);
      expect(selfIntersections(positions, triangles)).toBe(0);
    }, 30_000);
  }
});

describe("each style", () => {
  const triangles = breastTriangles(model);
  for (const [band, cup] of [[34, "DD"], [38, "G"], [48, "J"]] as const) {
    test(`shapes ${band}${cup} its own way without crossing`, () => {
      const body = solved(band, cup);
      const before = sideVolumes(model, body.positions, body.flat);
      const all = Object.fromEntries(STYLE_NAMES.map((name) => [name, fitted(body, name)])) as Record<StyleName, ReturnType<typeof fitted>>;
      for (const name of STYLE_NAMES) {
        CHECKS[name](all[name], all.soft);
        expect(selfIntersections(all[name].positions, triangles), name).toBe(0);
        sideVolumes(model, all[name].positions, body.flat).forEach((v, side) => expect(Math.abs(v / before[side] - 1), name).toBeLessThan(0.16));
      }
      expect(all.balconette.y).toBeGreaterThan(all.plunge.y);
    }, 60_000);
  }
});
