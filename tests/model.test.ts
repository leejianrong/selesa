import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { type Form, NEUTRAL_FORM, SAG_MAX } from "../src/model/breast.ts";
import { type Frame, NEUTRAL_FRAME } from "../src/model/frame.ts";
import { breastTriangles, mirrorOf, selfIntersections } from "../src/model/checks.ts";
import { clothingCover } from "../src/model/clothing.ts";
import { girthAt } from "../src/model/girth.ts";
import { loadModel } from "../src/model/load-node.ts";
import { breastVolume, projection, ribcageShape } from "../src/model/measure.ts";
import { aim, type Detail, domeProfile, NEUTRAL_DETAIL, nipplesOf, type Vec } from "../src/model/nipple.ts";
import { PRESETS } from "../src/model/presets.ts";
import { BANDS, buildFor, clampCm, parseSize, sizeLabel, sizeToCm, UK_CUPS, UNDERBUST_CM, volumeFor } from "../src/model/sizes.ts";
import { EXTENDED, solve } from "../src/model/solver.ts";

test("girth of a cylinder is its circumference", () => {
  const sides = 360;
  const radius = 0.1;
  const positions = new Float32Array(sides * 6);
  const triangles = new Uint32Array(sides * 6);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 2 * Math.PI;
    positions.set([radius * Math.cos(a), 0, radius * Math.sin(a), radius * Math.cos(a), 1, radius * Math.sin(a)], i * 6);
    const j = (i + 1) % sides;
    triangles.set([i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1], i * 6);
  }
  expect(girthAt(positions, triangles, 0.5)).toBeCloseTo(2 * Math.PI * radius, 4);
});

test("UK sizes convert to measurements and back", () => {
  expect(sizeToCm(32, "A")).toEqual({ underbust: 70, bust: 83 });
  expect(sizeToCm(34, "DD")).toEqual({ underbust: 75, bust: 75 + 13 + 4 * 2.54 });
  expect(parseSize(" 30 d ")).toEqual(sizeToCm(30, "D"));
  for (const label of ["32Z", "33A", "A32", ""]) expect(parseSize(label)).toBeNull();
  for (const band of BANDS) {
    for (const cup of UK_CUPS) {
      const { underbust, bust } = sizeToCm(band, cup);
      expect(sizeLabel(underbust, bust)).toBe(`${band}${cup}`);
    }
  }
  expect(sizeLabel(75, 70)).toBeNull();
  expect(parseSize("34F", "US")).toEqual(parseSize("34DDD", "US"));
  expect(parseSize("34DDD", "US")).toEqual(parseSize("34E", "UK"));
  const { underbust, bust } = sizeToCm(34, "F", "UK");
  expect(sizeLabel(underbust, bust, "US")).toBe("34G");
});

test("shipped assets contain no child or baby shapes (ADR-0003)", () => {
  const manifest = readFileSync(new URL("../public/model/manifest.json", import.meta.url), "utf8");
  const names: string[] = JSON.parse(manifest).targets.map((t: { name: string }) => t.name);
  expect(names.filter((n) => /baby|child|newborn/.test(n))).toEqual([]);
});

test("cup size grows the breast, not the ribcage", () => {
  const model = loadModel();
  const [small, large] = ["A", "G"].map((cup) => solve(model, sizeToCm(34, cup)));
  expect(large.shape.locals).toEqual({ ...small.shape.locals });
  const out = (s: typeof small) => projection(model, s.positions, model.blend(ribcageShape(s.shape)));
  expect(out(large) - out(small)).toBeGreaterThan(2);
});

test("large cups grow steadily and never cross themselves", () => {
  const model = loadModel();
  const faces = breastTriangles(model);
  let previous = 0;
  for (const [band, cup] of [[28, "G"], [28, "GG"], [34, "E"], [34, "FF"], [34, "H"], [34, "J"]] as const) {
    const { shape, positions, reached } = solve(model, sizeToCm(band, cup));
    const out = projection(model, positions, model.blend(ribcageShape(shape)));
    expect(reached).toBe(true);
    expect(selfIntersections(positions, faces)).toBe(0);
    if (band === 34) expect(out).toBeGreaterThan(previous);
    if (band === 34) previous = out;
  }
});

test("breast volume grows with the cup", () => {
  const model = loadModel();
  const volumes = ["AA", "B", "D", "F", "H", "J"].map((cup) => {
    const { positions, shape } = solve(model, sizeToCm(34, cup));
    return breastVolume(model, positions, model.blend(ribcageShape(shape)));
  });
  expect(volumes).toEqual([...volumes].sort((a, b) => a - b));
  expect(volumes[0]).toBeLessThan(250); // the smallest is still small
});

test("sister sizes hold the same volume", () => {
  const model = loadModel();
  for (const set of [["30DD", "32D", "34C", "36B"], ["34H", "36GG", "38G", "40FF"]]) {
    const volumes = set.map((size) => solve(model, parseSize(size)!).volume.got);
    expect(Math.max(...volumes) / Math.min(...volumes)).toBeLessThan(1.1);
  }
});

test("breast controls hold the size and leave the head and feet alone", () => {
  const model = loadModel();
  const faces = breastTriangles(model);
  const want = sizeToCm(34, "DD");
  const neutral = solve(model, want).positions;
  const nippleY = neutral[model.manifest.landmarks.nipple * 3 + 1];
  for (const key of Object.keys(NEUTRAL_FORM) as (keyof Form)[]) {
    for (const value of key === "sag" ? [0.35, SAG_MAX] : key === "rightSag" ? [0.5] : [-1, 1]) {
      const base = defaultShape();
      base.form[key] = value;
      const { positions, reached } = solve(model, want, EXTENDED, base);
      expect(reached).toBe(true);
      expect(selfIntersections(positions, faces)).toBe(0);
      expect(positions).not.toEqual(neutral);
      positions.forEach((x, i) => {
        if (Math.abs(neutral[i - (i % 3) + 1] - nippleY) > 0.3) expect(x).toBe(neutral[i]);
      });
    }
  }
}, 30_000);

test("sag lowers the breast while the ribcage and volume hold", () => {
  const model = loadModel();
  const faces = breastTriangles(model);
  const nipple = model.manifest.landmarks.nipple * 3;
  for (const [band, cup] of [[34, "B"], [34, "F"], [40, "C"], [48, "J"]] as const) {
    let previous = Infinity;
    for (const sag of [0, 0.25, 0.5, SAG_MAX]) {
      const base = defaultShape();
      base.form.sag = sag;
      const { positions, reached } = solve(model, sizeToCm(band, cup), EXTENDED, base);
      expect(reached).toBe(true);
      expect(selfIntersections(positions, faces)).toBe(0);
      expect(positions[nipple + 1]).toBeLessThan(previous);
      previous = positions[nipple + 1];
    }
  }
});

test("left and right can differ in size and sag", () => {
  const model = loadModel();
  const nipple = model.manifest.landmarks.nipple * 3;
  const mirror = mirrorOf(model, model.manifest.landmarks.nipple);
  const want = sizeToCm(34, "C");
  const larger = solve(model, want, EXTENDED, { ...defaultShape(), rightCups: 1 });
  expect(larger.reached).toBe(true);
  expect(larger.volume.got).toBeCloseTo(volumeFor(want), -1);
  expect(larger.rightVolume.got).toBeCloseTo(volumeFor(sizeToCm(34, "D")), -1);

  const base = defaultShape();
  base.form.rightSag = 0.5;
  const uneven = solve(model, want, EXTENDED, base).positions;
  const heights = [uneven[nipple + 1], uneven[mirror * 3 + 1]].sort((a, b) => a - b);
  expect(heights[1] - heights[0]).toBeGreaterThan(0.02);
});

test("the build follows the size, and every size is still reached", () => {
  const model = loadModel();
  expect(buildFor(sizeToCm(34, "C"))).toBeCloseTo(0.5);
  expect(buildFor(sizeToCm(34, "AA"))).toBeLessThan(buildFor(sizeToCm(34, "B")));
  expect(buildFor(sizeToCm(34, "DD"))).toBeGreaterThan(0.65);
  for (const band of BANDS) {
    for (const cup of ["AA", "C", "DD", "J"]) {
      const want = sizeToCm(band, cup);
      expect(solve(model, want, EXTENDED, { ...defaultShape(), weight: buildFor(want) }).reached).toBe(true);
    }
  }
}, 60_000);

test("the ribcage and shoulders change the frame while the size holds", () => {
  const model = loadModel();
  const want = sizeToCm(34, "DD");
  const body = (frame: Partial<Frame> = {}) => {
    const s = solve(model, want, EXTENDED, { ...defaultShape(), frame: { ...NEUTRAL_FRAME, ...frame } });
    expect(s.reached).toBe(true);
    expect(selfIntersections(s.positions, breastTriangles(model))).toBe(0);
    return s;
  };
  const plain = body();
  // Widest and deepest places of a slice of the torso, at the underbust.
  const slice = (positions: Float32Array) => {
    const at = model.manifest.landmarks.underbust * 3 + 1;
    const near = model.torsoVertices.filter((v) => Math.abs(positions[v * 3 + 1] - positions[at]) < 0.012);
    const x = near.map((v) => positions[v * 3]);
    const z = near.map((v) => positions[v * 3 + 2]);
    return (Math.max(...x) - Math.min(...x)) / (Math.max(...z) - Math.min(...z));
  };
  // The head's top and the outermost point above the underbust: the shoulder or arm.
  const tip = (positions: Float32Array) => {
    let y = -Infinity;
    for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
      const x = Math.abs(positions[v * 3]);
      if (x > 0.15 && x < 0.19) y = Math.max(y, positions[v * 3 + 1]);
    }
    return y;
  };
  expect(slice(body({ ribWidth: 1 }).positions)).toBeGreaterThan(slice(plain.positions));
  expect(slice(body({ ribWidth: -1 }).positions)).toBeLessThan(slice(plain.positions));
  expect(slice(body({ ribDepth: 1 }).positions)).toBeLessThan(slice(plain.positions));
  expect(body({ ribWidth: 1 }).shape.weight).toBeCloseTo(plain.shape.weight);
  expect(tip(body({ slope: 1 }).positions)).toBeLessThan(tip(plain.positions) - 0.005);
  expect(tip(body({ slope: -1 }).positions)).toBeGreaterThan(tip(plain.positions) + 0.005);
  const moved = body({ shoulders: 1 }).positions;
  expect(moved.some((value, i) => Math.abs(value - plain.positions[i]) > 0.01)).toBe(true);
}, 60_000);

test("nipples face forward, and turn down and outwards with sag", () => {
  const model = loadModel();
  const point = (cup: string, sag: number) => {
    const base = defaultShape();
    base.form.sag = sag;
    const { shape, positions } = solve(model, sizeToCm(34, cup), EXTENDED, base);
    return nipplesOf(model, shape).map(({ vertex, tilt, areola }) => {
      // The skin's outward direction: the normals of the triangles round the nipple.
      const normal: Vec = [0, 0, 0];
      const t = model.triangles;
      for (let f = 0; f < t.length; f += 3) {
        if (t[f] !== vertex && t[f + 1] !== vertex && t[f + 2] !== vertex) continue;
        const [a, b, c] = [t[f], t[f + 1], t[f + 2]].map((v) => [0, 1, 2].map((k) => positions[v * 3 + k]));
        const u = b.map((value, k) => value - a[k]);
        const w = c.map((value, k) => value - a[k]);
        normal[0] += u[1] * w[2] - u[2] * w[1];
        normal[1] += u[2] * w[0] - u[0] * w[2];
        normal[2] += u[0] * w[1] - u[1] * w[0];
      }
      const length = Math.hypot(...normal);
      const unit = normal.map((value) => value / length) as Vec;
      return { at: positions.slice(vertex * 3, vertex * 3 + 3), tilt, areola, way: aim(unit, tilt) };
    });
  };
  for (const cup of ["AA", "C", "DD", "J"]) {
    const [upright, hanging] = [point(cup, 0), point(cup, SAG_MAX)];
    for (const [i, side] of [1, -1].entries()) {
      for (const nipple of [upright[i], hanging[i]]) {
        expect(Math.sign(nipple.at[0])).toBe(side);
        expect(nipple.way[2]).toBeGreaterThan(0.4); // still forwards
        expect(nipple.areola).toBeGreaterThan(0.01);
        expect(nipple.areola).toBeLessThanOrEqual(0.021);
      }
      expect(hanging[i].tilt[1]).toBeLessThan(upright[i].tilt[1] - 0.2);
      expect(side * (hanging[i].tilt[0] - upright[i].tilt[0])).toBeGreaterThan(0.1);
      expect(hanging[i].way[1]).toBeLessThan(upright[i].way[1]);
    }
    // The two sides of an even body mirror each other.
    expect(upright[1].way[0]).toBeCloseTo(-upright[0].way[0], 1);
    expect(upright[1].way[1]).toBeCloseTo(upright[0].way[1], 1);
  }
}, 30_000);

test("the nipple options change what they name, and it stays round and inside the areola", () => {
  const model = loadModel();
  const { shape } = solve(model, sizeToCm(34, "C"), EXTENDED, defaultShape());
  const with_ = (detail: Partial<Detail> = {}) => nipplesOf(model, shape, { ...NEUTRAL_DETAIL, ...detail })[0];
  const plain = with_();
  expect(with_({ areolaSize: 1 }).areola).toBeGreaterThan(plain.areola);
  expect(with_({ areolaSize: -1 }).areola).toBeLessThan(plain.areola);
  expect(with_({ nippleSize: 1 }).radius).toBeGreaterThan(plain.radius);
  expect(with_({ nippleProjection: 1 }).height).toBeGreaterThan(plain.height);
  expect(with_({ nippleProjection: -1 }).height).toBeLessThan(plain.height);
  for (const k of [0, 1, 2]) {
    expect(with_({ areolaTone: 1 }).tint[k]).toBeLessThan(plain.tint[k]);
    expect(with_({ areolaTone: -1 }).tint[k]).toBeGreaterThan(plain.tint[k]);
  }
  for (const areolaSize of [-1, 1]) {
    for (const nippleSize of [-1, 1]) {
      for (const nippleProjection of [-1, 1]) {
        const it = with_({ areolaSize, nippleSize, nippleProjection });
        const profile = domeProfile(it.radius, it.height);
        expect(it.height).toBeLessThanOrEqual(1.1 * it.radius);
        expect(it.areola).toBeGreaterThan(profile[0][0]);
        expect(profile[0][1]).toBeLessThan(-0.0016); // the foot is under the skin
      }
    }
  }
}, 30_000);

test("height, build and age change the body while the size holds", () => {
  const model = loadModel();
  const want = sizeToCm(34, "DD");
  for (const edit of [{ height: 0 }, { height: 1 }, { weight: 0 }, { weight: 1 }, { age: 90 }]) {
    expect(solve(model, want, EXTENDED, { ...defaultShape(), ...edit }).reached).toBe(true);
  }
});

test("out-of-range measurements clamp and are reported", () => {
  expect(clampCm(10, UNDERBUST_CM)).toEqual({ value: 60, clamped: true });
  expect(clampCm(75, UNDERBUST_CM)).toEqual({ value: 75, clamped: false });
});

test("painted clothing covers the breasts, nipples and groin", () => {
  const model = loadModel();
  const cover = clothingCover(model);
  for (const v of model.breastVertices(0.01)) expect(cover[v]).toBeGreaterThan(0);
  expect(cover[model.manifest.landmarks.nipple]).toBeGreaterThan(0.01);
  // Legs part at the lowest midline vertex; the midline just above it is groin.
  const midline = [...new Set(model.torso)].filter((v) => Math.abs(model.base[v * 3]) < 0.001);
  const crotch = Math.min(...midline.map((v) => model.base[v * 3 + 1]));
  for (const v of midline) if (model.base[v * 3 + 1] < crotch + 0.1) expect(cover[v]).toBeGreaterThan(0);
});

test("a size out of reach is reported, not faked", () => {
  const { reached, girths } = solve(loadModel(), { underbust: 75, bust: 250 });
  expect(reached).toBe(false);
  expect(girths.bust).toBeLessThan(250);
});

test("the fold under mid-sized breasts does not cross itself", () => {
  const model = loadModel();
  const faces = breastTriangles(model);
  const cases = [[30, "F", 0], [30, "FF", 0], [30, "G", 0], [28, "F", 0.35], [44, "A", 0.35], [48, "AA", 0.7], [32, "E", 0.7], [42, "AA", 0.7]] as const;
  for (const [band, cup, sag] of cases) {
    const base = defaultShape();
    base.form.sag = sag;
    const { positions } = solve(model, sizeToCm(band, cup), EXTENDED, base);
    expect([band, cup, sag, selfIntersections(positions, faces)]).toEqual([band, cup, sag, 0]);
  }
});

test("base width spreads or narrows the breast while its volume holds", () => {
  const model = loadModel();
  const [narrow, plain, wide] = [-0.4, 0, 1].map((width) => {
    const base = defaultShape();
    base.form.width = width;
    const { positions, shape, volume } = solve(model, sizeToCm(34, "D"), EXTENDED, base);
    expect(volume.got / volume.target).toBeCloseTo(1, 1);
    return projection(model, positions, model.blend(ribcageShape(shape)));
  });
  expect(wide).toBeLessThan(plain);
  expect(narrow).toBeGreaterThan(plain);
});

test("every shape preset holds the size and does not cross itself", () => {
  const model = loadModel();
  const faces = breastTriangles(model);
  for (const [name, form] of Object.entries(PRESETS)) {
    for (const [band, cup] of [[30, "F"], [34, "B"], [34, "DD"], [40, "G"]] as const) {
      const { positions, reached } = solve(model, sizeToCm(band, cup), EXTENDED, { ...defaultShape(), form });
      expect([name, band, cup, reached, selfIntersections(positions, faces)]).toEqual([name, band, cup, true, 0]);
    }
  }
}, 30_000);

import { DRAFTS, draftProblems } from "../src/model/drafts.ts";
test("draft garments are well-formed and have a reference and notes", () => {
  for (const draft of DRAFTS) expect(draftProblems(draft), draft.id).toEqual([]);
});
