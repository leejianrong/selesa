import type { BodyModel, Shape } from "./body.ts";
import { crossSection, girthAt } from "./girth.ts";

export interface Girths { underbust: number; bust: number } // cm

/**
 * Bust is the fullest slice at the nipple. The window is narrow because the chest
 * above it, towards the armpits, is wider than a small bust.
 */
export function measureBust(model: BodyModel, positions: Float32Array): number {
  const nippleY = positions[model.manifest.landmarks.nipple * 3 + 1];
  let bust = 0;
  for (let dy = -0.02; dy <= 0.0101; dy += 0.01) bust = Math.max(bust, girthAt(positions, model.torso, nippleY + dy));
  return bust * 100;
}

/** Pass a shape without its cup size: a tape goes under the breast, never over it. */
export function measureUnderbust(model: BodyModel, ribcage: Float32Array): number {
  return girthAt(ribcage, model.torso, ribcage[model.manifest.landmarks.underbust * 3 + 1]) * 100;
}

/**
 * How far the nipple stands out from the breastbone at its own height, in cm. The
 * breastbone comes from the cup-neutral shape, where no breast covers it.
 */
export function projection(model: BodyModel, positions: Float32Array, ribcage: Float32Array): number {
  const n = model.manifest.landmarks.nipple * 3;
  // A true slice, so that a nipple between two rows of vertices still has a breastbone.
  let wall = -Infinity;
  for (const [x, z] of crossSection(ribcage, model.torso, 1, positions[n + 1]).points.values()) {
    if (Math.abs(x) < 0.02) wall = Math.max(wall, z);
  }
  return (positions[n + 2] - wall) * 100;
}

/** The same shape with a flat chest, to measure what is under the breasts. */
export const ribcageShape = (shape: Shape): Shape => ({ ...shape, breast: 0, breastRight: 0 });

/**
 * What each breast encloses beyond its flat chest, in ml: [left, right], the
 * wearer's right being negative x.
 */
export function sideVolumes(model: BodyModel, positions: Float32Array, flat: Float32Array): [number, number] {
  const sums: [number, number] = [0, 0];
  const { torso } = model;
  for (let f = 0; f < torso.length; f += 3) {
    const a = torso[f] * 3, b = torso[f + 1] * 3, c = torso[f + 2] * 3;
    const side = flat[a] + flat[b] + flat[c] < 0 ? 1 : 0;
    for (const [p, sign] of [[positions, 1], [flat, -1]] as const) {
      sums[side] += sign * (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
        + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2])
        + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]));
    }
  }
  return [(sums[0] / 6) * 1e6, (sums[1] / 6) * 1e6]; // a sixth per tetrahedron
}

/** The average volume of the two breasts, in ml. */
export function breastVolume(model: BodyModel, positions: Float32Array, flat: Float32Array): number {
  const [left, right] = sideVolumes(model, positions, flat);
  return (left + right) / 2;
}

/** Where a side's nipple is now: the left one is a landmark, the right its mirror. */
export function nippleOf(model: BodyModel, positions: Float32Array, side: 1 | -1): [number, number, number] {
  const { base, torsoVertices, manifest } = model;
  const n = manifest.landmarks.nipple * 3;
  let found = manifest.landmarks.nipple;
  if (side < 0) {
    let best = Infinity;
    for (const v of torsoVertices) {
      const d = Math.hypot(base[v * 3] + base[n], base[v * 3 + 1] - base[n + 1], base[v * 3 + 2] - base[n + 2]);
      if (d < best) [best, found] = [d, v];
    }
  }
  return [positions[found * 3], positions[found * 3 + 1], positions[found * 3 + 2]];
}
