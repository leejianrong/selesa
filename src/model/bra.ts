/**
 * The soft-cup bra as a region of the worn body: cups, band and straps, placed from
 * the cups that shaped it.
 *
 * Each vertex gets four distances in metres, chosen so that they change evenly
 * across a triangle. `insideBra` (and the shader, which does the same per pixel)
 * makes the fabric from them, so thin straps survive a coarse mesh:
 * 0, inside the cups, which meet in the middle, positive inside;
 * 1, height above the band's line;
 * 2, distance to the side of the strap's middle line;
 * 3, height above where the strap starts.
 */
import type { BodyModel } from "./body.ts";
import type { Cup } from "./softbody.ts";

export const BAND = { below: 0.024, above: 0.006 };
export const STRAP = 0.0085; // half width
/** Whatever the cut, this far round each nipple is always covered. */
export const ALWAYS_COVERED = 0.035;
export const FIELDS = 4;
/** How far from an edge a distance is told apart; the same both ways keeps edges straight. */
const REACH = 0.015;

/** How far inside the fabric a vertex is, from its four distances; negative outside. */
export function insideBra(fields: ArrayLike<number>, v: number): number {
  const [cup, band, strap, above] = [0, 1, 2, 3].map((k) => fields[v * FIELDS + k]);
  return Math.max(cup, Math.min(band + BAND.below, BAND.above - band), Math.min(STRAP - Math.abs(strap), above));
}

/** `cups` are the wearer's left (positive x) and right. */
export function braCover(model: BodyModel, positions: Float32Array, cups: [Cup, Cup]): Float32Array {
  const { base, torsoVertices, manifest } = model;
  const top = base[manifest.landmarks.nipple * 3 + 1] + 0.2; // over the shoulder, short of the neck
  const nipples = [nippleOf(model, positions, 1), nippleOf(model, positions, -1)];
  // One level band, under the lower cup.
  const under = Math.min(...cups.map((cup) => cup.centre[1] - cup.radii[1]));
  const cover = new Float32Array(manifest.vertexCount * FIELDS).fill(-REACH);
  const near = (value: number) => Math.min(REACH, Math.max(-REACH, value));

  for (let v = 0; v < manifest.vertexCount; v++) cover[v * FIELDS + 1] = cover[v * FIELDS + 2] = 1;

  for (const v of torsoVertices) {
    const x = positions[v * 3], y = positions[v * 3 + 1], z = positions[v * 3 + 2];
    const side = x >= 0 ? 0 : 1;
    const sign = side === 0 ? 1 : -1;
    const cup = cups[side];
    const [cx, cy, cz] = cup.centre;
    const [a, b] = cup.radii;
    const dx = x - cx, dz = z - cz;
    // Towards the armpit is positive.
    const outward = (dx * cup.out[1] - dz * cup.out[0]) * sign;
    // By depth alone: skin between large breasts faces sideways but is still in front.
    const front = z > cz - 0.06;
    const n = nipples[side];
    // The neckline dips in the middle of the chest and rises to the strap. It stays
    // clear of the nipple, so that the cup's own edge is what shows.
    const middle = Math.max(cy + 0.3 * b, n[1] + ALWAYS_COVERED);
    const neckline = (across: number) => middle + 0.4 * b * Math.min(1, Math.max(-0.5, across / a));

    let inside = ALWAYS_COVERED - Math.hypot(x - n[0], y - n[1], z - n[2]);
    if (front) inside = Math.max(inside, Math.min(neckline(outward) - y, y - (under - 0.004), 1.08 * a - outward));
    const strapX = Math.min(0.105, Math.max(0.06, Math.abs(cx) + 0.3 * a));
    const from = z > cz - 0.02 ? neckline(0.3 * a) - 0.012 : under;
    cover[v * FIELDS] = near(inside);
    // Not clipped: the shader adds the band's edges to this.
    cover[v * FIELDS + 1] = y - under;
    cover[v * FIELDS + 2] = Math.abs(x) - strapX;
    cover[v * FIELDS + 3] = near(Math.min(y - from, top - base[v * 3 + 1]));
  }
  return cover;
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
