import { describe, expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { braCover, insideBra } from "../src/model/bra.ts";
import { crotchVertex } from "../src/model/clothing.ts";
import { drape, underFabric } from "../src/model/drape.ts";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { loadModel } from "../src/model/load-node.ts";
import { nippleOf, projection, ribcageShape, sideVolumes } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { ALWAYS_COVERED, BRA_COLOURS, LOOKS, marginOf, type Cut, STYLE_NAMES, type StyleName, STYLES } from "../src/model/styles.ts";
import { BRA_COLOUR_COUNT } from "../src/model/spec.ts";

const model = loadModel();

function solved(band: number, cup: string, form: object = {}, frame: object = {}) {
  const base = defaultShape();
  Object.assign(base.form, form);
  Object.assign(base.frame, frame);
  base.weight = buildFor(sizeToCm(band, cup)); // as the app opens
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  return { positions, flat: model.blend(ribcageShape(shape)) };
}

/** A body with a style on, and what the checks look at. */
function fitted(body: ReturnType<typeof solved>, name: StyleName) {
  const worn = wear(model, body.positions, body.flat, STYLES[name]);
  const cover = braCover(model, worn.positions, worn.cups, STYLES[name]);
  const [x, y] = nippleOf(model, worn.positions, 1);
  const made = (STYLES[name] as Cut).bottom ? drape(model, worn.positions, worn.cups, name) : null;
  return { positions: worn.positions, cover, x, y, made, out: projection(model, worn.positions, body.flat), hidden: undefined as ((v: number) => boolean) | undefined };
}

/** Whether the skin at a vertex is hidden: by the painted bra, or under a bikini's fabric. */
function covered(it: ReturnType<typeof fitted>, v: number, name: StyleName) {
  if (!it.made) return insideBra(it.cover, v, STYLES[name]) > 0.004;
  return (it.hidden ??= underFabric(model, it.positions, it.made))(v);
}

const bodies = [
  [28, "AA", {}], [34, "C", {}], [38, "G", {}], [48, "J", {}], [34, "F", { sag: 0.7 }],
  ...Object.values(PRESETS).map((form) => [34, "D", form] as const),
] as const;

describe.each(STYLE_NAMES)("the %s bra", (name) => {
  for (const [band, cup, form] of bodies) {
    test(`covers both nipples and stays off the head on ${band}${cup} ${JSON.stringify(form)}`, () => {
      const it = fitted(solved(band, cup, form), name);
      const { positions, cover } = it;
      for (const side of [1, -1] as const) {
        const [nx, ny, nz] = nippleOf(model, positions, side);
        const near = model.torsoVertices.filter((v) =>
          Math.hypot(positions[v * 3] - nx, positions[v * 3 + 1] - ny, positions[v * 3 + 2] - nz) < marginOf(name) - 0.005);
        expect(near.length).toBeGreaterThan(3);
        for (const v of near) expect(covered(it, v, name)).toBe(true);
      }
      const neck = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.22;
      for (const v of model.torsoVertices) if (model.base[v * 3 + 1] > neck) expect(insideBra(cover, v, STYLES[name])).toBeLessThanOrEqual(0);
      if (it.made) for (let i = 1; i < it.made.positions.length; i += 3) expect(it.made.positions[i]).toBeLessThan(it.y + 0.16); // short of the neck
    }, 30_000);
  }
});

test("every style still covers the nipples on the most extreme frames", () => {
  const frames = [
    { ribWidth: 1, ribDepth: -1, shoulders: 1, slope: -1 },
    { ribWidth: -1, ribDepth: 1, shoulders: -1, slope: 1 },
  ];
  for (const frame of frames) {
    const body = solved(34, "DD", {}, frame);
    for (const name of STYLE_NAMES) {
      const it = fitted(body, name);
      for (const side of [1, -1] as const) {
        const [nx, ny, nz] = nippleOf(model, it.positions, side);
        for (const v of model.torsoVertices) {
          if (Math.hypot(it.positions[v * 3] - nx, it.positions[v * 3 + 1] - ny, it.positions[v * 3 + 2] - nz) < marginOf(name) - 0.005) {
            expect(covered(it, v, name), `${name} ${JSON.stringify(frame)}`).toBe(true);
          }
        }
      }
    }
  }
}, 120_000);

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
  // The triangle top again, with another bottom (and, for cross, crossed strings).
  ruched: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  bound: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  thong: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  crochet: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  cross: (it, soft) => expect(soft.y - it.y).toBeGreaterThan(0.003),
  // Strapless: nothing above the breasts.
  // The lingerie's own checks are cover: the loop above, and the crotch below.
  bralette: () => {},
  underwire: () => {},
  garter: () => {},
  camisole: () => {},
  bodysuit: () => {},
  twist: (it) => {
    const shoulder = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.14;
    for (const line of it.made!.cords) for (const p of line) expect(p[1]).toBeLessThan(shoulder);
  },
  bandeau: (it) => {
    const shoulder = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.14;
    for (const line of it.made!.cords) for (const p of line) expect(p[1]).toBeLessThan(shoulder);
  },
};

test("a triangle bikini's strings run from the cups to meet behind the neck", () => {
  for (const [band, cup] of [[30, "A"], [34, "DD"], [48, "J"]] as const) {
    const it = fitted(solved(band, cup), "triangle");
    const [left, , right] = it.made!.cords.slice(1); // after each triangle's edge, its string
    for (const [side, line] of [[1, left], [-1, right]] as const) {
      expect(line[0][1]).toBeGreaterThan(it.y + ALWAYS_COVERED);
      expect(line[0][1]).toBeLessThan(line[line.length - 1][1]);
      expect(Math.sign(line[0][0])).toBe(side);
      expect(line[line.length - 1][2]).toBeLessThan(line[0][2] - 0.08); // behind
    }
    expect(left[left.length - 1]).toEqual(right[right.length - 1]);
  }
}, 60_000);

test("only the thong set has gold rings, on both cups and both hips; the bound set a bead and the crochet set a bar", () => {
  const body = solved(34, "C");
  const of = (name: Parameters<typeof fitted>[1], kind?: string) => fitted(body, name).made!.rings!.filter((r) => r.kind === kind);
  expect(of("thong")).toHaveLength(8);
  for (const name of ["triangle", "ruched", "bound", "cross", "crochet"] as const) expect(of(name)).toHaveLength(0);
  expect(of("bound", "bead")).toHaveLength(1);
  expect(of("crochet", "bar")).toHaveLength(1);
}, 60_000);

describe.each(["triangle", "ruched", "bound", "thong", "crochet", "cross", "bandeau", "twist", "underwire", "garter", "bralette", "camisole", "bodysuit"] as const)("the %s set's bottom", (name) => {
  test("covers the crotch, front and back", () => {
    const it = fitted(solved(34, "C"), name);
    const crotch = it.positions[crotchVertex(model) * 3 + 1];
    const middle = model.torsoVertices.filter((v) => Math.abs(model.base[v * 3]) < 0.018 && it.positions[v * 3 + 1] >= crotch - 0.005 && it.positions[v * 3 + 1] < crotch + 0.06);
    expect(middle.length).toBeGreaterThan(10);
    for (const v of middle) expect(covered(it, v, name)).toBe(true);
  }, 30_000);
});

// Narrow bodies with little breast: the cup once left skin bare beside the
// nipple, and its outer edge ran in spikes down the ribs.
test.each([[44, "A", undefined], [28, "C", "Wide set"]] as const)("triangle cups on %i%s %s cover and stay on the breast", (band, cup, preset) => {
  const it = fitted(solved(band, cup, preset ? PRESETS[preset] : {}), "triangle");
  const cupPoints = it.made!.positions.subarray(0, 2 * 41 * 41 * 3);
  for (const side of [1, -1] as const) {
    const nipple = nippleOf(model, it.positions, side);
    for (const v of model.torsoVertices) {
      if (Math.hypot(...[0, 1, 2].map((k) => it.positions[v * 3 + k] - nipple[k])) < ALWAYS_COVERED - 0.005) expect(covered(it, v, "triangle")).toBe(true);
    }
    const first = side === 1 ? 0 : cupPoints.length / 2;
    for (let i = first; i < first + cupPoints.length / 2; i += 3) {
      expect(Math.hypot(cupPoints[i] - nipple[0], cupPoints[i + 1] - nipple[1], cupPoints[i + 2] - nipple[2])).toBeLessThan(0.15);
    }
  }
}, 60_000);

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

describe("colours and looks", () => {
  test("the share-link colour count matches the palette, and every look uses real colours and prints", () => {
    expect(BRA_COLOUR_COUNT).toBe(Object.keys(BRA_COLOURS).length);
    for (const [style, looks] of Object.entries(LOOKS)) {
      expect(STYLE_NAMES, style).toContain(style);
      for (const look of looks!) {
        expect(BRA_COLOURS, look.name).toHaveProperty(look.fabric);
        if (look.trim) expect(BRA_COLOURS, look.name).toHaveProperty(look.trim);
        expect(look.print ?? 0).toBeLessThan(7);
      }
    }
  });
});
