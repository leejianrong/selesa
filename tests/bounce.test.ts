import { Quaternion } from "three";
import { describe, expect, test } from "vitest";
import { bounce, jump, LEAN, MOVES, moved, rider } from "../src/model/bounce.ts";
import { defaultShape } from "../src/model/body.ts";
import { breastTriangles, selfIntersections } from "../src/model/checks.ts";
import { drape, underFabric } from "../src/model/drape.ts";
import { loadModel } from "../src/model/load-node.ts";
import { nippleOf, ribcageShape } from "../src/model/measure.ts";
import { buildFor, sizeToCm } from "../src/model/sizes.ts";
import { pose, poseDrape, skinned } from "../src/model/pose.ts";
import { wear } from "../src/model/softbody.ts";
import { solve } from "../src/model/solver.ts";
import { ALWAYS_COVERED, STYLES } from "../src/model/styles.ts";

const model = loadModel();
const triangles = breastTriangles(model);

function solved(band: number, cup: string) {
  const base = defaultShape();
  base.weight = buildFor(sizeToCm(band, cup));
  const { shape, positions } = solve(model, sizeToCm(band, cup), undefined, base);
  return { shape, positions, flat: model.blend(ribcageShape(shape)) };
}

/** How far the left nipple travels, top to bottom, against the body. */
function travel(motion: ReturnType<typeof bounce>) {
  const i = motion.vertices.indexOf(model.manifest.landmarks.nipple);
  const ys = Array.from({ length: MOVES.jump.frames }, (_, f) => motion.deltas[(f * motion.vertices.length + i) * 3 + 1]);
  return { ys, span: Math.max(...ys) - Math.min(...ys) };
}

test("a jump loops, moves the breasts less in a bra, and does not fold them through", () => {
  const body = solved(38, "G");
  const worn = wear(model, body.positions, body.flat, STYLES.soft);
  const bare = bounce(model, body.positions, body.flat, null);
  const held = bounce(model, body.positions, body.flat, worn.cups);
  for (const [motion, still] of [[bare, body.positions], [held, worn.positions]] as const) {
    const { ys, span } = travel(motion);
    expect(span).toBeGreaterThan(0.01);
    expect(span).toBeLessThan(0.1); // no long drawn-out landing (a 38G bare moves about 9 cm)
    // The last frame leads into the first: no jerk bigger than any within the loop.
    const steps = ys.slice(1).map((y, i) => Math.abs(y - ys[i]));
    expect(Math.abs(ys[0] - ys[MOVES.jump.frames - 1])).toBeLessThan(Math.max(...steps) * 1.2);
    for (let f = 0; f < MOVES.jump.frames; f++) expect(selfIntersections(moved(still, motion, f), triangles), `frame ${f}`).toBe(0);
  }
  expect(travel(held).span).toBeLessThan(travel(bare).span * 0.7);
}, 120_000);

test("only the crouch leans the chest, by the pose's own angle", () => {
  const leans = Array.from({ length: MOVES.jump.frames * 4 }, (_, i) => jump(i / MOVES.jump.frames / 4 * (MOVES.jump.frames / 30)).lean);
  expect(Math.max(...leans)).toBeCloseTo((LEAN * Math.PI) / 180, 1);
  expect(Math.min(...leans)).toBe(0);
});

// Painted tops move with their vertices; fabric of its own has to ride along.
describe.each(["triangle", "camisole"] as const)("the %s set, jumping", (style) => {
  test("keeps the nipples covered in every frame", () => {
    const body = solved(38, "G");
    const worn = wear(model, body.positions, body.flat, STYLES[style]);
    const made = drape(model, worn.positions, worn.cups, style);
    const motion = bounce(model, body.positions, body.flat, worn.cups, "jump", STYLES[style].hold);
    const ride = rider(model, worn.positions, motion, made);
    const nipples = [1, -1].map((side) => nippleOf(model, worn.positions, side as 1 | -1));
    const near = model.torsoVertices.filter((v) => nipples.some((n) => Math.hypot(...n.map((c, k) => worn.positions[v * 3 + k] - c)) < ALWAYS_COVERED - 0.005));
    for (let f = 0; f < MOVES.jump.frames; f++) {
      const hidden = underFabric(model, moved(worn.positions, motion, f), ride(made, f, new Quaternion(), 0));
      expect(near.filter((v) => !hidden(v)), `frame ${f}`).toEqual([]);
    }
  }, 120_000);
});

describe.each(["triangle", "camisole"] as const)("the %s set, walking", (style) => {
  test("keeps the nipples covered in every frame", () => {
    const body = solved(38, "G");
    const worn = wear(model, body.positions, body.flat, STYLES[style]);
    const made = drape(model, worn.positions, worn.cups, style);
    const motion = bounce(model, body.positions, body.flat, worn.cups, "walk", STYLES[style].hold);
    const ride = rider(model, worn.positions, motion, made);
    const joints = new Float32Array(model.manifest.rig.bones.length * 3);
    model.blend(body.shape, undefined, joints);
    const nipples = [1, -1].map((side) => nippleOf(model, worn.positions, side as 1 | -1));
    const near = model.torsoVertices.filter((v) => nipples.some((n) => Math.hypot(...n.map((c, k) => worn.positions[v * 3 + k] - c)) < ALWAYS_COVERED - 0.005));
    for (let f = 0; f < MOVES.walk.frames; f++) {
      const stance = pose(model, worn.positions, joints, "standing", 0, f / MOVES.walk.frames)!;
      const mesh = skinned(model, moved(worn.positions, motion, f), stance);
      const hidden = underFabric(model, mesh, ride(poseDrape(model, worn.positions, stance, made), f, stance.chest, 0));
      expect(near.filter((v) => !hidden(v)), `frame ${f}`).toEqual([]);
    }
  }, 120_000);
});
