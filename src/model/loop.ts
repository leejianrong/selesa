/** One frame of a walk or jump loop: the body and its fabric, posed and moved. Shared by the app and the runway. */
import { Quaternion } from "three";
import type { BodyModel } from "./body.ts";
import { type Motion, type Move, moved, PEAK, type rider } from "./bounce.ts";
import type { Drape } from "./drape.ts";
import { pose, poseDrape, skinned } from "./pose.ts";

const STILL = new Quaternion();

/**
 * Moving, every frame is a pose of its own, and the fabric is posed with it. Jumping, a
 * negative height is the hips sinking into a crouch, feet planted. `standing` is the
 * body as worn at rest, `drape` its garment (or null), `ride` from `rider` (or null).
 */
export function loopFrame(model: BodyModel, standing: Float32Array, joints: Float32Array, motion: Motion, ride: ReturnType<typeof rider> | null, drape: Drape | null, move: Move, posture: number, frame: number) {
  const frames = motion.heights.length;
  const walking = move === "walk";
  const at = motion.heights[frame];
  const leap = { crouch: Math.max(0, -at), air: Math.min(1, Math.max(0, at) / PEAK) };
  const stance = pose(model, standing, joints, "standing", posture, walking ? frame / frames : undefined, walking ? undefined : leap);
  const posed = stance && drape ? poseDrape(model, standing, stance, drape) : drape;
  const body = moved(standing, motion, frame);
  const mesh = stance ? skinned(model, body, stance) : body;
  const height = walking ? at : Math.max(0, at);
  for (let k = 1; k < mesh.length; k += 3) mesh[k] += height;
  return { positions: mesh, drape: ride && posed && ride(posed, frame, stance?.chest ?? STILL, height) };
}
