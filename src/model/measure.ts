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

/** The same shape with no cup size, to measure what is under the breasts. */
export const ribcageShape = (shape: Shape): Shape => ({ ...shape, cupsize: 0.5, firmness: 0.5 });
