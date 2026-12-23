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

/**
 * Raises both breasts on `positions` in place. It first presses out the small mound
 * the source chest has around each nipple, so size 0 is a smooth, flat chest. A
 * little below 0 is flatter still.
 */
export function addBreasts(model: BodyModel, positions: Float32Array, size: number): void {
  const nipple = model.manifest.landmarks.nipple * 3;
  const nippleX = Math.abs(positions[nipple]);
  const nippleY = positions[nipple + 1];
  const chestZ = positions[nipple + 2];
  // Ribcage width, relative to the base mesh, scales the footprint.
  const ribs = nippleX / Math.abs(model.base[nipple]);

  const mound = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (positions[i + 2] < chestZ - 0.08) continue;
    const distance = Math.hypot(Math.abs(positions[i]) - nippleX, positions[i + 1] - nippleY) / (0.055 * ribs);
    if (distance < 1) mound.set(v, 1 - smooth(0.6, 1, distance));
  }
  relax(model, positions, mound, 150);
  if (size === 0) return;

  // On a wide ribcage the breasts sit further in and lower than the source nipples.
  const centreX = nippleX / Math.sqrt(Math.max(1, ribs));
  const centreY = nippleY - 0.04 * Math.max(0, ribs - 1);
  const radius = ribs * (0.036 + 0.03 * Math.sqrt(Math.max(0, size)));
  const projection = PROJECTION * size;
  const sag = Math.min(0.5, Math.max(0, 0.2 + 0.4 * size));

  const moved = new Float32Array(positions.length);
  const soften = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    const x = positions[i];
    // Fades out round the side of the chest; a hard cut would leave a flat edge.
    const front = smooth(chestZ - 0.13, chestZ - 0.06, positions[i + 2]);
    if (front === 0) continue;
    soften.set(v, 0.5);
    const dx = Math.abs(x) - centreX;
    const dy = positions[i + 1] - centreY;
    const upper = smooth(-0.3, 0.6, dy / radius);
    // The footprint narrows towards the top and bottom, so it reads as round, not square.
    const across = dx / (radius * 1.1);
    const up = dy / (radius * (0.95 + 0.3 * upper));
    const r2 = across * across + up * up;
    if (r2 >= 1) continue;
    // A rounder dome below, a longer and gentler slope above.
    const height = projection * (1 - r2) ** (0.7 + 0.6 * upper) * smooth(0, 0.035, Math.abs(x)) * front;
    // The lower half drops further than the rim, so the underside hangs as a
    // curve instead of running flat back to the chest.
    const lower = 1 - smooth(-0.9, 0.3, dy / radius);
    moved.set([Math.sign(x) * OUTWARD * height, -sag * height * (1 + 0.45 * lower), height], i);
  }
  // Smoothing the movement, not the surface, rounds the rim and keeps the body's detail.
  relax(model, moved, soften, 4);
  for (const v of soften.keys()) for (let k = 0; k < 3; k++) positions[v * 3 + k] += moved[v * 3 + k];
}
