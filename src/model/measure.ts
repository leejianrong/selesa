import type { BodyModel } from "./body.ts";
import { girthAt } from "./girth.ts";

export interface Girths { underbust: number; bust: number } // cm

/** Bust is the fullest slice within 4 cm of the nipple; underbust sits below the fold. */
export function measure(model: BodyModel, positions: Float32Array): Girths {
  const { landmarks } = model.manifest;
  const nippleY = positions[landmarks.nipple * 3 + 1];
  let bust = 0;
  for (let dy = -0.04; dy <= 0.0401; dy += 0.01) bust = Math.max(bust, girthAt(positions, model.torso, nippleY + dy));
  const underbust = girthAt(positions, model.torso, positions[landmarks.underbust * 3 + 1]);
  return { underbust: underbust * 100, bust: bust * 100 };
}
