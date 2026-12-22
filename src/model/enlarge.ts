/**
 * Cup sizes past the source data. Stretching its targets folds the surface, so
 * instead the largest source shape is scaled up, in height and depth together,
 * about a point on the chest wall. Width grows about the midline, so the two
 * breasts can never cross each other.
 */
import type { BodyModel } from "./body.ts";

const WIDTH = 0.3; // how much of the growth goes into width
const UPWARD = 0.2; // the upper slope grows far less than the lower one
const SAG = 0.4; // metres of drop per metre of added depth

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Grows `positions` in place; `amount` 1 roughly doubles the breast. */
export function enlarge(model: BodyModel, positions: Float32Array, amount: number): void {
  const nipple = model.manifest.landmarks.nipple * 3;
  const nippleY = positions[nipple + 1];
  // The breastbone at nipple height anchors the chest wall.
  let sternum = -Infinity;
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (Math.abs(positions[i]) < 0.01 && Math.abs(positions[i + 1] - nippleY) < 0.015) sternum = Math.max(sternum, positions[i + 2]);
  }
  const nippleX = Math.abs(positions[nipple]);
  for (const v of model.torsoVertices) {
    const i = v * 3;
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    const wall = sternum - 2.5 * x * x;
    const depth = z - wall;
    if (depth <= 0) continue;
    const distance = Math.hypot(Math.abs(x) - nippleX, y - nippleY);
    const grow = amount * (1 - smooth(0.07, 0.23, distance)) * smooth(0, 0.02, depth);
    if (grow === 0) continue;
    const anchor = nippleY + 0.02;
    positions[i] = x * (1 + WIDTH * grow);
    const rise = y > anchor ? UPWARD : 1;
    positions[i + 1] = anchor + (y - anchor) * (1 + grow * rise) - SAG * grow * depth;
    positions[i + 2] = wall + depth * (1 + grow);
  }
}
