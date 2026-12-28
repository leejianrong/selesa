import { describe, expect, test } from "vitest";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { loadModel } from "../src/model/load-node.ts";
import { ribcageShape, sideVolumes } from "../src/model/measure.ts";
import { sizeToCm } from "../src/model/sizes.ts";
import { settle, stepper, TISSUE, type SoftBody, wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";

/** One tetrahedron, 10 cm on a side, held by three corners on an upright wall. */
const single: SoftBody = {
  count: 4,
  shape: Float64Array.from([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0, 0, 0, 0.1]),
  free: Uint8Array.from([0, 0, 0, 1]),
  tets: Int32Array.from([0, 1, 2, 3]),
  edges: new Int32Array(0),
  skin: new Map(),
  chest: new Map(),
};

describe("soft body", () => {
  test("without gravity it stays at its unloaded shape", () => {
    const x = settle(single, single.shape, TISSUE, { gravity: 0, steps: 50 });
    x.forEach((value, k) => expect(value).toBeCloseTo(single.shape[k], 5));
  });

  test("with the chest leaning forward, gravity pulls it forward rather than down", () => {
    const tip = (lean: number) => {
      const { x, step } = stepper(single, single.shape, TISSUE);
      for (let n = 0; n < 300; n++) step(1 / 600, 9.81, 1, 0.97, lean);
      return [x[10], x[11]]; // the free corner's height and how far it stands out
    };
    const [upright, bent] = [tip(0), tip(Math.PI / 2)];
    expect(upright[0]).toBeLessThan(-0.02); // upright, it sags
    expect(bent[0]).toBeGreaterThan(-0.002); // bent over, it no longer does
    expect(bent[1]).toBeGreaterThan(upright[1]); // and is drawn out a little
  });

  test("under gravity it sags and keeps its volume", () => {
    const x = settle(single, single.shape, TISSUE, { steps: 600 });
    const [, ay, az] = x.subarray(9);
    expect(ay).toBeLessThan(-0.005);
    // Held on one face, its volume is in proportion to how far the tip stands out.
    expect(Math.abs(az / 0.1 - 1)).toBeLessThan(0.03);
  });
});

describe("in the soft cup", () => {
  const model = loadModel();
  const tris = breastTriangles(model);

  for (const [band, cup] of [[34, "B"], [38, "G"], [48, "J"]] as const) {
    test(`${band}${cup} is lifted, keeps its volume and does not cross itself`, () => {
      const { shape, positions } = solve(model, sizeToCm(band, cup));
      const flat = model.blend(ribcageShape(shape));
      const worn = wear(model, positions, flat).positions;
      const n = model.manifest.landmarks.nipple * 3 + 1;
      expect(worn[n]).toBeGreaterThan(positions[n]);
      const before = sideVolumes(model, positions, flat);
      sideVolumes(model, worn, flat).forEach((v, side) => expect(Math.abs(v / before[side] - 1)).toBeLessThan(0.08));
      expect(selfIntersections(worn, tris)).toBe(0);
    }, 30_000);
  }
});
