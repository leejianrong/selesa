import { describe, expect, test } from "vitest";
import { defaultShape } from "../src/model/body.ts";
import { crotchVertex } from "../src/model/clothing.ts";
import { drape, underFabric } from "../src/model/drape.ts";
import { loadModel } from "../src/model/load-node.ts";
import { nippleOf, ribcageShape } from "../src/model/measure.ts";
import { gusset, pose, poseDrape, type PoseName, POSE_NAMES, skinned, skinOf, underlay } from "../src/model/pose.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { ALWAYS_COVERED, type Cut, STYLE_NAMES, STYLES } from "../src/model/styles.ts";

const model = loadModel();
// Every pose but the rest one, and with rounded shoulders too.
const moving: [PoseName, number][] = POSE_NAMES.flatMap((name): [PoseName, number][] => (name === "standing" ? [[name, 1]] : [[name, 0], [name, 1]]));

function solved(band: number, cup: string) {
  const base = defaultShape();
  base.weight = buildFor(sizeToCm(band, cup));
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  const joints = new Float32Array(model.manifest.rig.bones.length * 3);
  model.blend(shape, undefined, joints);
  return { shape, positions, joints, flat: model.blend(ribcageShape(shape)) };
}

test("standing is the body as solved", () => {
  const body = solved(34, "C");
  expect(pose(model, body.positions, body.joints, "standing")).toBeNull();
  // Asking for the joints does not change the body.
  expect(model.blend(body.shape, undefined, body.joints)).toEqual(model.blend(body.shape));
});

test("rounding the shoulders brings them and the head forward, feet where they were", () => {
  const body = solved(34, "C");
  const posed = skinned(model, body.positions, pose(model, body.positions, body.joints, "standing", 1)!);
  const moved = (v: number) => [0, 1, 2].map((k) => posed[v * 3 + k] - body.positions[v * 3 + k]);
  const top = model.torsoVertices.reduce((a, b) => (body.positions[b * 3 + 1] > body.positions[a * 3 + 1] ? b : a));
  expect(moved(top)[2]).toBeGreaterThan(0.03);
  for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
    if (body.positions[v * 3 + 1] < body.positions[crotchVertex(model) * 3 + 1] - 0.2) expect(Math.hypot(...moved(v))).toBeLessThan(1e-4);
  }
});

test("every vertex is wholly held by its bones", () => {
  const { weight } = skinOf(model);
  const { influences } = model.manifest.rig;
  for (let v = 0; v < model.manifest.vertexCount; v++) {
    let whole = 0;
    for (let k = 0; k < influences; k++) whole += weight[v * influences + k];
    expect(Math.abs(whole - 1)).toBeLessThan(0.001);
  }
});

// The painted tops and shorts are marked vertex by vertex, so they follow any
// pose by themselves. Fabric with a shape of its own is posed separately.
describe.each(STYLE_NAMES.filter((name) => (STYLES[name] as Cut).bottom))("the %s set, posed", (style) => {
  test.each([[30, "A"], [34, "DD"], [48, "J"]] as const)("covers the nipples and the crotch on %i%s", (band, cup) => {
    const body = solved(band, cup);
    const worn = wear(model, body.positions, body.flat, STYLES[style]);
    const made = drape(model, worn.positions, worn.cups, style);
    const nipples = [1, -1].map((side) => nippleOf(model, worn.positions, side as 1 | -1));
    const crotch = worn.positions[crotchVertex(model) * 3 + 1];
    const near = model.torsoVertices.filter((v) => nipples.some((n) => Math.hypot(...n.map((c, k) => worn.positions[v * 3 + k] - c)) < ALWAYS_COVERED - 0.005));
    const between = model.torsoVertices.filter((v) => Math.abs(model.base[v * 3]) < 0.018 && worn.positions[v * 3 + 1] >= crotch - 0.005 && worn.positions[v * 3 + 1] < crotch + 0.06);
    expect(near.length).toBeGreaterThan(6);
    expect(between.length).toBeGreaterThan(10);
    // Standing, the gusset is painted: nothing between the legs is bare.
    const standing = underFabric(model, worn.positions, made), strip = gusset(model, worn.positions);
    expect(between.filter((v) => !standing(v) && strip[v] <= 0), "crotch, standing").toEqual([]);
    for (const [name, posture] of moving) {
      const posed = pose(model, worn.positions, body.joints, name, posture)!;
      const positions = skinned(model, worn.positions, posed);
      const hidden = underFabric(model, positions, poseDrape(model, worn.positions, posed, made));
      const painted = underlay(model, worn.positions, made);
      expect(near.filter((v) => !hidden(v)), `nipples, ${name} ${posture}`).toEqual([]);
      // Skin that comes through between the legs is painted as fabric.
      expect(between.filter((v) => !hidden(v) && painted[v] <= 0), `crotch, ${name} ${posture}`).toEqual([]);
    }
  }, 120_000);
});

test("walking keeps a foot on the floor, and loops", async () => {
  const { foot, DOWN } = await import("../src/model/gait.ts");
  for (let u = 0; u < 1; u += 0.01) {
    const feet = [foot(u), foot(u + 0.5)];
    expect(Math.min(...feet.map((f) => f.y))).toBeLessThan(0.02);
  }
  for (const edge of [0, DOWN]) {
    const [a, b] = [foot(edge - 1e-6), foot(edge + 1e-6)];
    expect(Math.hypot(a.z - b.z, a.y - b.y)).toBeLessThan(1e-3);
  }
});
