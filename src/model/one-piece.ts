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
    [0, 0], [7, 0.1], [12.8, 0.7], [14.7, 2.4], // front waist, rounded at the hip
    [13.5, 6], [11.2, 10.5], [8.4, 15], [5.8, 19.5], [4.2, 23.5], // front leg opening: one sweep in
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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
  const f = clamp01((v - a) / (b - a));
  return f * f * (3 - 2 * f);
};
/** The value of a line's y at an x (or the reverse), by linear steps between points. */
const lookup = (line: Point[], key: 0 | 1, value: number) => {
  const other = 1 - key;
  const up = line[line.length - 1][key] >= line[0][key];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    if (up ? b[key] >= value : b[key] <= value) {
      const f = b[key] === a[key] ? 0 : clamp01((value - a[key]) / (b[key] - a[key]));
      return a[other] + (b[other] - a[other]) * f;
    }
  }
  return line[line.length - 1][other];
};

/**
 * A one-piece design as a grid: `at(s, t)` is the flat point with s across and
 * t down, each 0 to 1. Rows run from the front waist edge to the back waist
 * edge, columns from the left edge to the right, and the sides are the leg
 * openings. `yCrotch` is where the sheet is narrowest, the line that lies
 * underneath the body; `wideFront` and `wideBack` are the waist corners' half-widths.
 */
export function sewn(piece: OnePiece) {
  const right = curve(piece.edge, 16);
  const third = Math.floor(right.length / 5);
  const narrow = right.reduce((best, p, i) => (i >= third && i <= 4 * third && p[0] < right[best][0] ? i : best), third);
  const argmax = (from: number, to: number) => right.reduce((best, p, i) => (i >= from && i < to && p[0] > right[best][0] ? i : best), from);
  const [top, bottom] = [argmax(0, narrow), argmax(narrow, right.length)];
  const side = right.slice(top, bottom + 1);
  const topEdge = right.slice(0, top + 1);
  const bottomEdge = right.slice(bottom);
  const [wideFront, wideBack] = [right[top][0], right[bottom][0]];
  const length = right[right.length - 1][1];
  const at = (s: number, t: number): Point => {
    const u = 2 * s - 1, r = Math.abs(u);
    const [from, to] = [lookup(topEdge, 0, r * wideFront), lookup(bottomEdge, 0, r * wideBack)];
    const y = from + t * (to - from);
    return [u * lookup(side, 1, y), y];
  };
  /** How far a point of the grid is from the nearest edge, in cm. */
  const inside = (s: number, t: number) => {
    const u = 2 * s - 1, r = Math.abs(u);
    const [from, to] = [lookup(topEdge, 0, r * wideFront), lookup(bottomEdge, 0, r * wideBack)];
    const y = from + t * (to - from);
    return Math.min(y - from, to - y, (1 - r) * lookup(side, 1, y));
  };
  /** 1 where lace is, 0 where solid: a trim inside the edges, with the strip between the legs left clear. */
  const lace = (s: number, t: number) => {
    if (!piece.lace) return 0;
    const [x, y] = at(s, t);
    const [from, to, half] = piece.gusset;
    const e = Math.hypot(x / (half * 1.5), (y - (from + to) / 2) / ((to - from) / 2 + 3));
    return smooth(piece.lace, piece.lace - 0.5, inside(s, t)) * smooth(0.9, 1.15, e);
  };
  return { at, lace, yCrotch: right[narrow][1], length, wideFront, wideBack };
}
export type Sewn = ReturnType<typeof sewn>;

/**
 * A one-piece design as SVG, in cm: fabric, lace trim along the edges with the
 * strip between the legs left solid, a bound edge, and any strings. `id` names the lace pattern and clip.
 */
export function drawn(piece: OnePiece, colour: string, trim: string, id: string): string {
  const d = `M ${outlinePoints(piece).map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(" L ")} Z`;
  const [from, to, half] = piece.gusset;
  const strings = piece.strings.flatMap((line) => [1, -1].map((s) => `<path d="M ${line.map(([x, y]) => `${s * x} ${y}`).join(" L ")}" stroke="${trim}" stroke-width="0.5" fill="none" stroke-linecap="round"/>`)).join("");
  const net = piece.lace ? `<defs><pattern id="${id}" width="2" height="2" patternUnits="userSpaceOnUse">
    <rect width="2" height="2" fill="#fff" opacity="0.18"/><path d="M0 0 L2 2 M2 0 L0 2" stroke="#fff" stroke-opacity="0.55" stroke-width="0.14" fill="none"/>
    <circle cx="1" cy="1" r="0.45" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="0.2"/></pattern><clipPath id="c${id}"><path d="${d}"/></clipPath></defs>
    <g clip-path="url(#c${id})"><path d="${d}" fill="none" stroke="url(#${id})" stroke-width="${piece.lace * 2}"/>
    <ellipse cx="0" cy="${(from + to) / 2}" rx="${half * 1.5}" ry="${(to - from) / 2 + 3}" fill="${colour}"/></g>` : "";
  return `<path d="${d}" fill="${colour}"/>${net}<path d="${d}" fill="none" stroke="${piece.lace ? colour : trim}" stroke-width="${piece.lace ? 0.5 : 0.9}" stroke-linejoin="round"/>${strings}`;
}

/** Bottoms from the owner's screenshots (2026-12-30), see docs/design-loop.md. Same drawing as BIKINI_ONE: the right edge, front waist to back waist. */
export const RUCHED_ONE: OnePiece = {
  label: "Ruched tie bottom",
  lace: 0,
  gusset: [0, 0, 0],
  strings: [],
  edge: [
    [0, 0.6], [6, 0.3], [12.5, 0.4], // front waist, out to the hip bone
    [10.5, 2.2], [7.2, 4.6], [4.6, 7.6], [3.3, 11], [2.7, 15], [2.5, 20], // the cut climbs to the hip and sweeps in
    [2.9, 25], [4.8, 29], [7.6, 33.5], [9.8, 37.5], // back
    [10.2, 39.5], [7, 41], [0, 41.5],
  ],
};
export const THONG_ONE: OnePiece = {
  label: "Thong bottom",
  lace: 0,
  gusset: [0, 0, 0],
  strings: [],
  edge: [
    [0, 0.6], [3.5, 0.3], [7.5, 0.3], // a small triangle in front
    [5.8, 2.6], [3.9, 5.4], [2.8, 8.5], [2.3, 12], [2.1, 17], [2.1, 22],
    [2.1, 26], [2.6, 29], [4, 32], [5.4, 35], [6.5, 38],
    [6.5, 39.8], [4, 40.8], [0, 41],
  ],
};
export const BOUND_ONE: OnePiece = {
  label: "Bound high-cut bottom",
  lace: 0,
  gusset: [0, 0, 0],
  strings: [],
  edge: [
    [0, 0.4], [7, 0.3], [14.5, 0.5], [14.8, 2],
    [11.5, 4.6], [7.6, 7.6], [4.8, 10.6], [3.4, 14], [2.9, 18.5], [2.8, 23],
    [3.2, 27], [4.6, 30], [7.2, 33], [10.5, 36], [13, 38.2],
    [13.2, 39.6], [9, 40.4], [0, 40.8],
  ],
};
