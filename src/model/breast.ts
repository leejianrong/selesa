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

/**
 * Raises both breasts on `positions` in place. `size` 0 leaves the chest as it is;
 * a little below 0 presses it flatter, for the smallest cups on wide ribcages.
 */
export function addBreasts(model: BodyModel, positions: Float32Array, size: number): void {
  if (size === 0) return;
  const nipple = model.manifest.landmarks.nipple * 3;
  const centreX = Math.abs(positions[nipple]);
  const centreY = positions[nipple + 1];
  const chestZ = positions[nipple + 2];
  // Ribcage width, relative to the base mesh, scales the footprint.
  const ribs = centreX / Math.abs(model.base[nipple]);
  const radius = ribs ** 1.5 * (0.042 + 0.038 * Math.sqrt(Math.max(0, size)));
  const projection = PROJECTION * size;
  const sag = Math.min(0.5, Math.max(0, 0.2 + 0.4 * size));

  for (const v of model.torsoVertices) {
    const i = v * 3;
    const x = positions[i];
    // Fades out round the side of the chest; a hard cut would leave a flat edge.
    const front = smooth(chestZ - 0.13, chestZ - 0.06, positions[i + 2]);
    if (front === 0) continue;
    const dx = Math.abs(x) - centreX;
    const dy = positions[i + 1] - centreY;
    const upper = smooth(-0.3, 0.6, dy / radius);
    // The footprint narrows towards the top and bottom, so it reads as round, not square.
    const across = dx / (radius * 1.1);
    const up = dy / (radius * (0.95 + 0.3 * upper));
    const r2 = across * across + up * up;
    if (r2 >= 1) continue;
    // A rounder dome below, a longer and gentler slope above.
    const height = projection * (1 - r2) ** (0.7 + 0.6 * upper) * smooth(0, 0.02, Math.abs(x)) * front;
    positions[i] = x + Math.sign(x) * OUTWARD * height;
    // The lower half drops further than the rim, so the underside hangs as a
    // curve instead of running flat back to the chest.
    const lower = 1 - smooth(-0.9, 0.3, dy / radius);
    positions[i + 1] -= sag * height * (1 + 0.45 * lower);
    positions[i + 2] += height;
  }
}
