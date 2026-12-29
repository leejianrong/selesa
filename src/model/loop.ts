/** One frame of a walk or jump loop: the body and its fabric, posed and moved. Shared by the app and the runway. */
import { Quaternion } from "three";
import type { BodyModel } from "./body.ts";
import { type Motion, type Move, moved, PEAK, type rider } from "./bounce.ts";
import type { Drape, Point } from "./drape.ts";
import type { Gait } from "./gait.ts";
import { pose, poseDrape, skinned } from "./pose.ts";

const STILL = new Quaternion();

/**
 * Moving, every frame is a pose of its own, and the fabric is posed with it. Jumping, a
 * negative height is the hips sinking into a crouch, feet planted. `standing` is the
 * body as worn at rest, `drape` its garment (or null), `ride` from `rider` (or null).
 */
export function loopFrame(model: BodyModel, standing: Float32Array, joints: Float32Array, motion: Motion, ride: ReturnType<typeof rider> | null, drape: Drape | null, move: Move, posture: number, frame: number) {
  const frames = motion.heights.length;
  const walking = move !== "jump";
  const at = motion.heights[frame];
  const leap = { crouch: Math.max(0, -at), air: Math.min(1, Math.max(0, at) / PEAK) };
  const stance = pose(model, standing, joints, "standing", posture, walking ? frame / frames : undefined, walking ? undefined : leap, move === "runway" ? "runway" : "walk");
  const posed = stance && drape ? poseDrape(model, standing, stance, drape) : drape;
  const body = moved(standing, motion, frame);
  const mesh = stance ? skinned(model, body, stance) : body;
  const height = walking ? at : Math.max(0, at);
  for (let k = 1; k < mesh.length; k += 3) mesh[k] += height;
  return { positions: mesh, drape: ride && posed && ride(posed, frame, stance?.chest ?? STILL, height) };
}

/** The walk stopped mid-stride with the hands on the hips, at a phase of the walk (0 to 1): breasts at rest. */
export function holdFrame(model: BodyModel, standing: Float32Array, joints: Float32Array, drape: Drape | null, step: number, gait: Gait = "walk") {
  const stance = pose(model, standing, joints, "hips", 0, step, undefined, gait)!;
  return { positions: skinned(model, standing, stance), drape: drape && poseDrape(model, standing, stance, drape) };
}

/** A frame a fraction `t` of the way from `a` to `b`: the same body and garment, so the same points. */
export function mixFrames(a: { positions: Float32Array; drape: Drape | null }, b: { positions: Float32Array; drape: Drape | null }, t: number) {
  const mix = (x: Float32Array, y: Float32Array) => x.map((v, i) => v + (y[i] - v) * t);
  const point = (p: Point, q: Point): Point => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  let drape: Drape | null = null;
  if (a.drape && b.drape) {
    const [x, y] = [a.drape, b.drape];
    drape = {
      ...x,
      positions: mix(x.positions, y.positions),
      cords: x.cords.map((line, i) => (y.cords[i]?.length === line.length ? line.map((p, k) => point(p, y.cords[i][k])) : line)),
      bows: x.bows.map(({ at, out }, i) => (y.bows[i] ? { at: point(at, y.bows[i].at), out: point(out, y.bows[i].out) } : { at, out })),
    };
  }
  return { positions: mix(a.positions, b.positions), drape: drape ?? a.drape };
}
