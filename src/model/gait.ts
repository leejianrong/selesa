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
export const BOB = 0.016;
/** How high the hips are, against the middle: highest over the standing leg. */
export const bob = (phase: number) => BOB * Math.cos(4 * Math.PI * (phase - DOWN / 2));

/** A foot's place from where it stands (z forwards, y up) and its tip, degrees toe down. */
export function foot(phase: number) {
  const u = ((phase % 1) + 1) % 1;
  const ease = (t: number) => t * t * (3 - 2 * t);
  if (u < DOWN) {
    const t = u / DOWN;
    // Heel first, flat through the middle, then up onto the toes.
    const tip = t < 0.2 ? -12 * (1 - ease(t / 0.2)) : t > 0.65 ? 28 * ease((t - 0.65) / 0.35) : 0;
    return { z: STRIDE * (0.5 - t), y: tip > 0 ? 0.0011 * tip : 0, tip };
  }
  const t = (u - DOWN) / (1 - DOWN);
  return { z: STRIDE * (ease(t) - 0.5), y: 0.031 * (1 - t) + LIFT * Math.sin(Math.PI * t), tip: 28 - 40 * ease(t) };
}
