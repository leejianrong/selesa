/**
 * The breast itself: a smooth form raised from the flat chest. It has a long,
 * gentle upper slope and a round lower half, widens with its own size and with
 * the ribcage, and settles a little as it grows.
 *
 * Every point moves along the same direction by an amount that depends on where
 * it sits on the chest, which keeps the surface from passing through itself.
 */
import type { BodyModel } from "./body.ts";

const PROJECTION = 0.1; // metres at size 1
const OUTWARD = 0.12; // sideways movement per metre of projection

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Averages each listed vertex's values with its neighbours', `weight` of the way. */
function relax(model: BodyModel, data: Float32Array, weights: Map<number, number>, rounds: number): void {
  const vertices = Int32Array.from(weights.keys());
  const weight = Float64Array.from(weights.values());
  const rings = [...weights.keys()].map((v) => Int32Array.from(model.neighbours.get(v)!, (n) => n * 3));
  const next = new Float64Array(vertices.length * 3);
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < vertices.length; i++) {
      const at = vertices[i] * 3;
      const ring = rings[i];
      let x = 0, y = 0, z = 0;
      for (let n = 0; n < ring.length; n++) {
        x += data[ring[n]];
        y += data[ring[n] + 1];
        z += data[ring[n] + 2];
      }
      next[i * 3] = data[at] + weight[i] * (x / ring.length - data[at]);
      next[i * 3 + 1] = data[at + 1] + weight[i] * (y / ring.length - data[at + 1]);
      next[i * 3 + 2] = data[at + 2] + weight[i] * (z / ring.length - data[at + 2]);
    }
    for (let i = 0; i < vertices.length; i++) data.set(next.subarray(i * 3, i * 3 + 3), vertices[i] * 3);
  }
}

/** Shape controls, 0 neutral. None of them changes the volume a size holds. */
export interface Form {
  firmness: number; // soft breasts sit lower
  spacing: number; // further apart
  position: number; // higher on the chest
  projection: number; // narrower and further forward
  fullness: number; // more at the top
  sag: number; // 0..1: the breast hangs over its fold and the top empties
  rightSag: number; // added to `sag` for the wearer's right breast only
}
export const NEUTRAL_FORM: Form = { firmness: 0, spacing: 0, position: 0, projection: 0, fullness: 0, sag: 0, rightSag: 0 };

/** Where the nipples are, and the ribcage width relative to the base mesh. */
function frame(model: BodyModel, positions: Float32Array) {
  const nipple = model.manifest.landmarks.nipple * 3;
  const nippleX = Math.abs(positions[nipple]);
  return { nippleX, nippleY: positions[nipple + 1], chestZ: positions[nipple + 2], ribs: nippleX / Math.abs(model.base[nipple]) };
}

/** Presses out the small mound the source chest has around each nipple. */
export function flattenChest(model: BodyModel, positions: Float32Array): void {
  const { nippleX, nippleY, chestZ, ribs } = frame(model, positions);

  const mound = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (positions[i + 2] < chestZ - 0.08) continue;
    const distance = Math.hypot(Math.abs(positions[i]) - nippleX, positions[i + 1] - nippleY) / (0.055 * ribs);
    if (distance < 1) mound.set(v, 1 - smooth(0.6, 1, distance));
  }
  relax(model, positions, mound, 150);
}

/**
 * Raises both breasts on a flattened chest, in place. A size of 0 leaves that side
 * flat and a little below 0 presses it flatter still. `right` is the wearer's right
 * (negative x).
 */
export function raiseBreasts(model: BodyModel, positions: Float32Array, left: number, form: Form, right = left): void {
  const { nippleX, nippleY, chestZ, ribs } = frame(model, positions);

  const side = (size: number, hang: number) => {
    // Gravity: the heavier the breast, the more it hangs before any sag is asked
    // for, and firm tissue resists it. This is a rule of thumb, not a simulation.
    const weight = 0.35 * smooth(0.3, 1.6, size) * (1 - 0.6 * form.firmness);
    const asked = Math.min(1, Math.max(0, hang));
    const sag = asked + (1 - asked) * weight;
    // Large breasts widen as well as project, so they do not turn into cones.
    const radius = ribs * (0.036 + 0.03 * Math.sqrt(Math.max(0, size)) + 0.016 * Math.max(0, size)) * (1 - 0.18 * form.projection);
    return {
      sag,
      size,
      radius,
      projection: PROJECTION * size,
      // On a wide ribcage the breasts sit further in and lower than the source nipples.
      centreX: nippleX / Math.sqrt(Math.max(1, ribs)) + 0.015 * form.spacing + 0.008 * sag,
      centreY: nippleY - 0.04 * Math.max(0, ribs - 1) + 0.025 * form.position,
      settle: Math.min(0.5, Math.max(0, 0.2 + 0.4 * size)) * (1 - 0.6 * form.firmness),
    };
  };
  const sides = [side(left, form.sag), side(right, form.sag + form.rightSag)];

  const moved = new Float32Array(positions.length);
  const soften = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    const x = positions[i];
    // Fades out round the side of the chest; a hard cut would leave a flat edge.
    const front = smooth(chestZ - 0.13, chestZ - 0.06, positions[i + 2]);
    if (front === 0) continue;
    soften.set(v, 0.5);
    const { sag, radius, projection, size, centreX, centreY, settle } = sides[x < 0 ? 1 : 0];
    if (projection === 0) continue;
    const dx = Math.abs(x) - centreX;
    const dy = positions[i + 1] - centreY;
    const upper = smooth(-0.3, 0.6, dy / radius);
    // The footprint narrows towards the top and bottom, so it reads as round, not square.
    // A sagging breast is narrower where it leaves the chest.
    // A narrow chest has only so much room towards the arm.
    const wide = radius * 1.1 * (1 + 0.15 * sag - 0.25 * sag * upper);
    const across = dx / (dx > 0 ? Math.min(wide, 0.09 * ribs) : wide);
    const up = dy / (radius * (0.95 + upper * (0.3 + 0.25 * form.fullness + 0.35 * sag)));
    const r2 = across * across + up * up;
    if (r2 >= 1) continue;
    // A rounder dome below, a longer and gentler slope above. Sag empties the top.
    const dome = (1 - r2) ** (0.7 - 0.2 * sag * (1 - upper) + upper * (0.6 - 0.45 * form.fullness + 1.2 * sag));
    // The breasts stay apart at the breastbone.
    const height = projection * dome * smooth(0.004, 0.045, Math.abs(x)) * front;
    // The lower half drops further than the rim, so the underside hangs as a
    // curve instead of running flat back to the chest.
    const lower = 1 - smooth(-0.9, 0.3, dy / radius);
    // Sag lowers the whole outer dome by the same amount, so it stays round, while
    // the rim stays put. The drop depends only on height, which keeps it from folding
    // through itself.
    // The underside swells downwards most halfway out, which rounds it and hangs
    // it over the fold. Height still rises steadily from the rim, so it cannot
    // pass through itself.
    const out = Math.min(1, height / projection);
    const pouch = lower * 4 * out * (1 - out) * radius * (0.35 + 0.45 * sag) * Math.min(1, Math.max(0, size)) * (1 - 0.5 * form.firmness);
    const drop = settle * height * (1 + 0.45 * lower) + sag * Math.min(0.1, 0.85 * radius) * Math.min(1, Math.max(0, 0.05 + 1.3 * size)) * smooth(0, 0.35 * projection, height) * front + pouch * front;
    moved.set([Math.sign(x) * OUTWARD * height, -drop, height * (1 - 0.25 * sag)], i);
  }
  // Smoothing the movement, not the surface, rounds the rim and keeps the body's detail.
  relax(model, moved, soften, 6);
  for (const v of soften.keys()) for (let k = 0; k < 3; k++) positions[v * 3 + k] += moved[v * 3 + k];
  // Skin spreads a hard turn over a little distance: ease the surface itself where
  // the underside meets the chest.
  const ease = new Map<number, number>();
  for (const v of soften.keys()) {
    const side = sides[positions[v * 3] < 0 ? 1 : 0];
    const low = 1 - smooth(-0.6, 0, (positions[v * 3 + 1] - side.centreY) / side.radius);
    const shifted = Math.hypot(moved[v * 3], moved[v * 3 + 1], moved[v * 3 + 2]);
    if (low * shifted > 0) ease.set(v, 0.5 * low * smooth(0.004, 0.02, shifted));
  }
  relax(model, positions, ease, 3);
}
