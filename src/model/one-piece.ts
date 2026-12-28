/**
 * Bottoms as ONE flat sheet, in centimetres with y downwards: from the front
 * waist (y = 0), down the front panel, along the strip between the legs, and on
 * to the back waist. The outline is a single smooth curve with no corners but the
 * four at the waist, so a leg opening cannot come out jagged or notched.
 * Designs only: none of them is on a body yet.
 */
import type { Point } from "./patterns.ts";

export interface OnePiece {
  label: string;
  /** The right-hand edge, from the middle of the front waist round to the middle of the back waist. */
  edge: Point[];
  /** How deep the lace runs inside the outline (cm), 0 for none. */
  lace: number;
  /** The strip between the legs, always solid: y from, to, and half-width. */
  gusset: [number, number, number];
  /** Strings, as lines from a waist corner. */
  strings: Point[][];
}

/** A smooth curve through the points (Catmull-Rom), as many points as asked per span. */
export function curve(points: Point[], per = 12): Point[] {
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((a) => 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)) as Point);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

/** The whole outline, clockwise on screen: the right edge down, then the left edge back up. */
export function outlinePoints({ edge }: OnePiece): Point[] {
  const right = curve(edge);
  const left = right.slice(1, -1).reverse().map(([x, y]): Point => [-x, y]);
  return [...right, ...left];
}

export const BRIEFS_ONE: OnePiece = {
  label: "Briefs",
  lace: 1.6,
  gusset: [17, 31, 4.5],
  strings: [],
  edge: [
    [0, 0], [7, 0.15], [13, 0.7], [15, 2.2], // front waist, rounded at the hip
    [14.3, 6], [12, 10.5], [8.8, 15], [5.8, 19.5], [4.2, 23.5], // front leg opening: one sweep in
    [3.6, 27.5], // the narrowest, under the crotch
    [4.4, 32], [7.5, 36.5], [11.5, 40.5], [14.6, 43.8], // back widens over about 8 cm to the cheek
    [15.4, 46], [13, 47.3], [7, 47.8], [0, 48], // back waist
  ],
};

export const BIKINI_ONE: OnePiece = {
  label: "Bikini bottom",
  lace: 0,
  gusset: [0, 0, 0],
  strings: [[[8.5, 0.3], [15, -3.2]], [[12.4, 41.8], [17.4, 45.3]]],
  edge: [
    [0, 0.6], [4.5, 0.2], [8.5, 0.3], // front waist, dipping slightly in the middle
    [7.2, 4], [5.4, 8], [3.8, 12], [2.8, 16], [2.3, 20], // the cut sweeps in to the strip
    [2.2, 24], // between the legs
    [3.2, 28], [5.8, 32], [9, 36], [11.8, 39.5], // back, widening over about 8 cm
    [12.4, 41.4], [9, 42.6], [0, 43],
  ],
};
