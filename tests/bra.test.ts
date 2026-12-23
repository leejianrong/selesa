import { describe, expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { ALWAYS_COVERED, braCover, insideBra, nippleOf } from "../src/model/bra.ts";
import { loadModel } from "../src/model/load-node.ts";
import { ribcageShape } from "../src/model/measure.ts";
import { PRESETS } from "../src/model/presets.ts";
import { sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";

const model = loadModel();
const bodies = [
  [28, "AA", {}], [34, "C", {}], [38, "G", {}], [48, "J", {}], [34, "F", { sag: 0.7 }], [34, "D", PRESETS.Shallow],
] as const;

describe("the bra", () => {
  for (const [band, cup, form] of bodies) {
    test(`covers both nipples and stays off the head on ${band}${cup} ${JSON.stringify(form)}`, () => {
      const base = defaultShape();
      Object.assign(base.form, form);
      const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
      const worn = wear(model, positions, model.blend(ribcageShape(shape)));
      const cover = braCover(model, worn.positions, worn.cups);
      for (const side of [1, -1] as const) {
        const [nx, ny, nz] = nippleOf(model, worn.positions, side);
        const near = model.torsoVertices.filter((v) =>
          Math.hypot(worn.positions[v * 3] - nx, worn.positions[v * 3 + 1] - ny, worn.positions[v * 3 + 2] - nz) < ALWAYS_COVERED - 0.005);
        expect(near.length).toBeGreaterThan(3);
        for (const v of near) expect(insideBra(cover, v)).toBeGreaterThan(0.004);
      }
      const neck = model.base[model.manifest.landmarks.nipple * 3 + 1] + 0.22;
      for (const v of model.torsoVertices) if (model.base[v * 3 + 1] > neck) expect(insideBra(cover, v)).toBeLessThanOrEqual(0);
    }, 30_000);
  }
});
