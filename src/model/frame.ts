/** The frame under the breasts: ribcage and shoulders. Every control is -1..1. */
import type { BodyModel } from "./body.ts";

export interface Frame {
  ribWidth: number; // across, at the same underbust: wider and flatter, or narrower and deeper
  ribDepth: number; // front to back
  shoulders: number; // width, on the source data's shape
  slope: number; // from square to sloping
}

export const NEUTRAL_FRAME: Frame = { ribWidth: 0, ribDepth: 0, shoulders: 0, slope: 0 };

/** How far the tip of a shoulder moves down, or up, at the ends of the slope. */
const DROP = 0.018; // metres

const ramp = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Lowers or raises the shoulders, the arms with them, leaving the neck, head and
 * breasts where they are. It is one smooth function of position, so nothing
 * tears. Places are measured from the underbust to the top of the head, so that
 * they hold on a tall or a short body.
 */
export function slopeShoulders(model: BodyModel, out: Float32Array, slope: number, joints?: Float32Array) {
  const count = model.manifest.bodyVertexCount;
  const under = out[model.manifest.landmarks.underbust * 3 + 1];
  let top = -Infinity;
  for (let v = 0; v < count; v++) top = Math.max(top, out[v * 3 + 1]);
  const span = top - under;
  const drop = (points: Float32Array, v: number) => {
    const x = Math.abs(points[v * 3]) / span;
    const u = (points[v * 3 + 1] - under) / span;
    // Evenly from the neck out into the upper arm, so the shoulder line turns
    // as one and no knob is left at its tip.
    const t = Math.min(1, Math.max(0, (x - 0.09) / 0.4));
    const along = (t + ramp(0, 1, t)) / 2;
    if (along === 0) return;
    const high = Math.max(ramp(0.2, 0.45, u), ramp(0.4, 0.55, x)); // the arms, wherever they hang
    const head = ramp(0.52, 0.66, u) * (1 - ramp(0.2, 0.32, x));
    points[v * 3 + 1] -= slope * DROP * along * high * (1 - head);
  };
  // The eyes come after the body and are never near a shoulder.
  for (let v = 0; v < count; v++) drop(out, v);
  // The joints move with the flesh round them.
  if (joints) for (let j = 0; j < joints.length / 3; j++) drop(joints, j);
}
