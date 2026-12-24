/**
 * A bra as a region of the worn body: cups, band and straps, cut as its style says
 * (styles.ts) and placed from the cups that shaped it.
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
import { nippleOf } from "./measure.ts";
import { ALWAYS_COVERED, type Cut, DEFAULT_STYLE, STYLES } from "./styles.ts";
export const FIELDS = 4;
/** How far from an edge a distance is told apart; the same both ways keeps edges straight. */
const REACH = 0.015;

/** How far inside the fabric a vertex is, from its four distances; negative outside. */
export function insideBra(fields: ArrayLike<number>, v: number, { band: edge, strap: width }: Cut = STYLES[DEFAULT_STYLE]): number {
  const [cup, band, strap, above] = [0, 1, 2, 3].map((k) => fields[v * FIELDS + k]);
  return Math.max(cup, Math.min(band + edge.below, edge.above - band), Math.min(width.half - Math.abs(strap), above));
}

/** `cups` are the wearer's left (positive x) and right. */
export function braCover(model: BodyModel, positions: Float32Array, cups: [Cup, Cup], cut: Cut = STYLES[DEFAULT_STYLE]): Float32Array {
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
    // The neckline stays clear of the nipple, so that the cup's own edge is what shows.
    const { height, clear, slope, inner, outer } = cut.neckline;
    const rise = (across: number) => slope * b * Math.min(outer, Math.max(inner, across / a));
    let clearance = n[1] + clear;
    if (cut.steep) clearance = n[1] + clear * Math.hypot(1, (slope * b) / a) - rise(Math.abs(n[0]) - Math.abs(cx));
    const level = Math.max(cy + height * b, clearance);
    const neckline = (across: number) => Math.max(under + cut.gore, level + rise(across));

    let inside = ALWAYS_COVERED - Math.hypot(x - n[0], y - n[1], z - n[2]);
    if (front || cut.side === null) {
      // A steep edge is measured straight across: along the cup's tilted face, the
      // front of a large breast would count as nearer the middle than the chest behind it.
      let fabric = Math.min(neckline(cut.steep ? Math.abs(x) - Math.abs(cx) : outward) - y, y - (under - 0.004));
      if (cut.side !== null) fabric = Math.min(fabric, cut.side * a - outward);
      inside = Math.max(inside, fabric);
    }
    const { strap } = cut;
    const strapX = Math.min(strap.to, Math.max(strap.from, Math.abs(cx) + strap.out * a));
    // The strap starts a little below the edge where they meet.
    const meets = cut.steep ? strapX - Math.abs(cx) : strap.out * a;
    const from = z > cz - 0.02 ? neckline(meets) - 0.012 : under;
    cover[v * FIELDS] = near(inside);
    // Not clipped: the shader adds the band's edges to this.
    cover[v * FIELDS + 1] = y - under;
    cover[v * FIELDS + 2] = Math.abs(x) - strapX;
    cover[v * FIELDS + 3] = near(Math.min(y - from, top - base[v * 3 + 1]));
  }
  return cover;
}
