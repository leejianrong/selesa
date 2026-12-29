/**
 * The walk (M3), of our own making: no motion capture. It is on the spot, as on
 * a treadmill. A phase runs from 0 to 1 over two steps; at 0 the left heel
 * comes down.
 */
export const STRIDE = 0.44; // metres a foot travels under the body
export const LIFT = 0.075; // and how high it comes off the floor
/** How much of the cycle a foot is down. */
export const DOWN = 0.6;
/** The hips' rise and fall each step, either side of the middle, metres. */
export const BOB = 0.024;
/** How high the hips are, against the middle: highest over the standing leg. */
export const bob = (phase: number) => BOB * Math.cos(4 * Math.PI * (phase - DOWN / 2));

/**
 * How a walk is carried: the plain walk of the app, or a model's on the runway
 * (slower, a longer step, each foot placed in front of the other, the hips leading).
 */
export const GAITS = {
  walk: { frames: 32, stride: STRIDE, cross: 0.6, out: 0, roll: 4, shift: 0.02, yaw: 6, ribs: 9, head: 7 },
  runway: { frames: 48, stride: 0.66, cross: -0.15, out: 0.045, roll: 8, shift: 0.035, yaw: 11, ribs: 4, head: 2 },
};
export type Gait = keyof typeof GAITS;

/** A foot's place from where it stands (z forwards, y up), its tip (degrees toe down) and how far through its swing it is (0 to 1, out and in). */
export function foot(phase: number, stride = STRIDE) {
  const u = ((phase % 1) + 1) % 1;
  const ease = (t: number) => t * t * (3 - 2 * t);
  if (u < DOWN) {
    const t = u / DOWN;
    // Heel first, flat through the middle, then up onto the toes.
    const tip = t < 0.2 ? -12 * (1 - ease(t / 0.2)) : t > 0.65 ? 28 * ease((t - 0.65) / 0.35) : 0;
    return { z: stride * (0.5 - t), y: tip > 0 ? 0.0011 * tip : 0, tip, swing: 0 };
  }
  const t = (u - DOWN) / (1 - DOWN);
  return { z: stride * (ease(t) - 0.5), y: 0.031 * (1 - t) + LIFT * Math.sin(Math.PI * t), tip: 28 - 40 * ease(t), swing: Math.sin(Math.PI * t) };
}
