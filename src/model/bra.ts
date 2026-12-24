/**
 * A bra or bikini as a region of the worn body: cups, band and straps, cut as its style says
 * (styles.ts) and placed from the cups that shaped it.
 *
 * Each vertex gets four distances in metres, chosen so that they change evenly
 * across a triangle. `insideBra` (and the shader, which does the same per pixel)
 * makes the fabric from them, so thin straps survive a coarse mesh:
 * 0, inside the cups, which meet in the middle, or a bikini's briefs, positive inside;
 * 1, height above the band's line;
 * 2, distance to the side of the strap's middle line;
 * 3, height above where the strap starts.
 */
import type { BodyModel } from "./body.ts";
import type { Cup } from "./softbody.ts";
import { briefsCover } from "./clothing.ts";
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
  const briefs = cut.bottom ? briefsCover(model) : null;
  // A straight edge is level with the higher of the two sides' own.
  const straight = Math.max(...cups.map((cup, i) => Math.max(cup.centre[1] + cut.neckline.height * cup.radii[1], nipples[i][1] + cut.neckline.clear)));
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
    let neckline = (across: number) => Math.max(under + cut.gore, level + rise(across));
    if (cut.straight !== undefined) {
      const behind = Math.min(1, Math.max(0, (cz - z) / 0.06));
      neckline = () => straight + behind * (under + cut.straight! - straight);
    }
    // Where a triangle comes to its point, and the middle of its foot.
    const apex = Math.max(cy + height * b, n[1] + clear);
    const middle = (Math.abs(cx) + Math.abs(n[0])) / 2;

    let inside = ALWAYS_COVERED - Math.hypot(x - n[0], y - n[1], z - n[2]);
    if (front || cut.side === null) {
      // A steep edge is measured straight across: along the cup's tilted face, the
      // front of a large breast would count as nearer the middle than the chest behind it.
      let fabric = Math.min(neckline(cut.steep ? Math.abs(x) - Math.abs(cx) : outward) - y, y - (under - 0.004));
      if (cut.side !== null) fabric = Math.min(fabric, cut.side * a - outward);
      if (cut.triangle !== undefined) {
        const half = (cut.triangle * a * (apex - y)) / (apex - under) + cut.strap.half;
        // The lower edge curves up with the cup, leaving no flap beside the breast.
        const hem = Math.max(under, cy - b * Math.sqrt(1 - 0.6 * Math.min(1, (outward / a) ** 2))) - 0.006;
        // Nor does it reach round onto the ribs behind the outer side.
        fabric = Math.min(half - Math.abs(Math.abs(x) - middle), y - hem, apex - y, Math.max(z - (cz - 0.012), -outward));
      }
      inside = Math.max(inside, fabric);
    }
    const { strap } = cut;
    let strapX = Math.min(strap.to, Math.max(strap.from, Math.abs(cx) + strap.out * a));
    // A strap runs down into the cup, so that it cannot stop short of it.
    let from = under;
    if (strap.neck !== undefined) {
      // A halter leans in from the point of the triangle towards the neck.
      const up = Math.min(1, Math.max(0, (y - apex) / (top - apex)));
      strapX = middle + up * (strap.neck - middle);
      // It goes no further down the back than the tie behind the neck.
      const height = base[v * 3 + 1];
      const behind = z < cz - 0.1;
      from = z > cz - 0.02 ? apex - 0.02 : top - (behind ? 2 * strap.half : 0.015);
      if (behind) inside = Math.max(inside, Math.min(strap.neck + strap.half - Math.abs(x), height - (top - 2 * strap.half), top - height));
    }
    // Below the breasts it is the briefs alone, told apart further from their edges:
    // clipped as close as a strap's, a curved edge comes out bumpy on the coarse mesh.
    cover[v * FIELDS] = briefs && y < under - 0.05 ? briefs[v] : near(inside);
    // Not clipped: the shader adds the band's edges to this.
    cover[v * FIELDS + 1] = y - under;
    cover[v * FIELDS + 2] = Math.abs(x) - strapX;
    cover[v * FIELDS + 3] = near(Math.min(y - from, top - base[v * 3 + 1]));
  }
  return cover;
}
