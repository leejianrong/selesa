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

/** Where a triangle comes to its point, and the middle of its foot. */
function trianglePoint({ centre, radii }: Cup, nipple: number[], { neckline }: Cut) {
  return {
    apex: Math.max(centre[1] + neckline.height * radii[1], nipple[1] + neckline.clear),
    middle: (Math.abs(centre[0]) + Math.abs(nipple[0])) / 2,
  };
}

export type Point = [number, number, number];

/**
 * A halter's strings, as lines through space: from the point of each triangle
 * straight up to the neck, touching the body only where it stands in the way, then
 * round behind the neck, where the two meet.
 */
export function halterStrings(model: BodyModel, positions: Float32Array, cups: [Cup, Cup], cut: Cut): Point[][] {
  if (cut.strap.neck === undefined) return [];
  const { base, torsoVertices, manifest } = model;
  const height = base[manifest.landmarks.nipple * 3 + 1] + 0.19; // where the strings turn round the neck
  const at = (v: number): Point => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
  // Fixed points of the neck, picked on the unshaped body so that they move with it.
  const around = torsoVertices.filter((v) => Math.abs(base[v * 3 + 1] - height) < 0.012 && Math.abs(base[v * 3]) < 0.062);
  const zs = around.filter((v) => Math.abs(base[v * 3]) < 0.01).map((v) => base[v * 3 + 2]);
  const axis = (Math.min(...zs) + Math.max(...zs)) / 2;
  /** The neck's outermost point that way round: 0 is the front, pi / 2 the side. */
  const ring = (side: number, angle: number) => {
    const reach = (v: number) => side * base[v * 3] * Math.sin(angle) + (base[v * 3 + 2] - axis) * Math.cos(angle);
    return around.reduce((best, v) => (reach(v) > reach(best) ? v : best));
  };
  return [1, -1].map((side, i) => {
    const front = ring(side, 0.9);
    const { apex, middle } = trianglePoint(cups[i], nippleOf(model, positions, side as 1 | -1), cut);
    const [, neckY, neckZ] = at(front);
    const neckX = at(front)[0];
    const bottom = apex - 0.022; // tucked into the fabric
    const across = (y: number) => side * middle + (neckX - side * middle) * Math.min(1, Math.max(0, (y - bottom) / (neckY - bottom)));
    // How far forward the skin comes along the string's way up.
    const skin: [number, number][] = [];
    for (const v of torsoVertices) {
      const [x, y, z] = at(v);
      if (y > bottom - 0.008 && y < neckY && z > positions[ring(side, Math.PI / 2) * 3 + 2] && Math.abs(x - across(y)) < 0.012) skin.push([y, z]);
    }
    skin.sort((a, b) => a[0] - b[0]);
    const start = Math.max(...skin.filter(([y]) => y < bottom + 0.008).map(([, z]) => z), neckZ);
    // Pulled tight: the convex hull of the skin between the two ends.
    const taut: [number, number][] = [];
    for (const point of [[bottom, start] as [number, number], ...skin.filter(([y]) => y > bottom), [neckY, neckZ] as [number, number]]) {
      while (taut.length > 1) {
        const [a, b] = [taut[taut.length - 2], taut[taut.length - 1]];
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) < 0) break;
        taut.pop();
      }
      taut.push(point);
    }
    const lifted = 0.003;
    const behind = [1.35, 1.8, 2.25, 2.7, Math.PI].map((angle): Point => {
      const [x, y, z] = at(ring(side, angle));
      return [x + side * Math.sin(angle) * 0.005, y, z + Math.cos(angle) * 0.005];
    });
    behind[behind.length - 1][0] = 0; // the two meet
    return [...taut.map(([y, z]): Point => [across(y), y, z + lifted]), ...behind];
  });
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
    const { apex, middle } = trianglePoint(cup, n, cut);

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
        fabric = Math.min(half - Math.abs(Math.abs(x) - middle), y - hem, apex - y, Math.max(z - (cz - 0.008), Math.min(-outward, y - (cy - 0.5 * b))));
      }
      inside = Math.max(inside, fabric);
    }
    const { strap } = cut;
    const strapX = Math.min(strap.to, Math.max(strap.from, Math.abs(cx) + strap.out * a));
    cover[v * FIELDS] = near(inside);
    // Not clipped: the shader adds the band's edges to this.
    cover[v * FIELDS + 1] = y - under;
    cover[v * FIELDS + 2] = Math.abs(x) - strapX;
    // A strap runs down into the cup, so that it cannot stop short of it. A halter's
    // strings are not painted: they are pulled straight (halterStrings).
    cover[v * FIELDS + 3] = cut.strapless || strap.neck !== undefined ? -REACH : near(Math.min(y - under, top - base[v * 3 + 1]));
    // Low on the body there are no cups or straps: the fields draw the briefs, and
    // their hip string as a strap lying level.
    if (briefs && base[v * 3 + 1] < briefs.crotch + 0.2) {
      cover[v * FIELDS] = briefs.panel[v];
      cover[v * FIELDS + 2] = briefs.string[v];
      // Off well above the string, or a line shows where the fields change meaning.
      cover[v * FIELDS + 3] = briefs.string[v] < 0.05 ? REACH : -REACH;
    }
  }
  return cover;
}
