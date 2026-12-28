/**
 * The surface a bottom's fabric lies on: the body pulled taut. Its middle line
 * is the hull of the body's own, from the front of the waist round underneath
 * to the back; across each point of it lies the hull of that section of the
 * body. A hull bridges every hollow and crease, so that edges stay the curves
 * they were cut as and nothing of the body under the fabric is traced.
 */
import type { Point } from "./drape.ts";
import type { Sewn } from "./one-piece.ts";

const LIFT = 0.005; // off the hull
const ROWS = 60; // from the waist to underneath
/** Behind, how far above the crotch the fabric has widened to the whole cheek: a short ramp left a neck with square shoulders. */
const BACK_RAMP = 0.07;
/** How much of the lower front corner is taken off towards the sides, and how far out all of it is. */
const [ROUND, ROUND_AT, ROUND_SOFT] = [0.012, 0.06, 0.01];
type Pair = [number, number];

/** One side of a hull, from points in order along it. The last point is left off. */
function chain(list: Pair[]) {
  const turn = (o: Pair, a: Pair, b: Pair) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const out: Pair[] = [];
  for (const p of list) {
    while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
    out.push(p);
  }
  out.pop();
  return out;
}

/** Andrew's monotone chain: the hull's points, going round one way. */
function hull(points: Pair[]): Pair[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...chain(sorted), ...chain([...sorted].reverse())];
}

/** A line's length up to each of its points. */
function lengths(line: Pair[]) {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return out;
}

/** The point a given length along a line, and the direction of the line there. */
function along(line: Pair[], walked: number[], length: number): { p: Pair; way: Pair } {
  let i = 1;
  while (i < line.length - 1 && walked[i] < length) i++;
  const [a, b] = [line[i - 1], line[i]];
  const step = walked[i] - walked[i - 1] || 1;
  const f = Math.max(0, Math.min(1, (length - walked[i - 1]) / step));
  return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], way: [(b[0] - a[0]) / step, (b[1] - a[1]) / step] };
}

export interface Half {
  /**
   * The point `down` of the way from the waist to underneath, and to the side of
   * the middle line by what `want` asks, given the width there is and how level
   * the row lies (1 round the hips, 0 between the legs). Positive `side` is +x.
   */
  at(down: number, side: number, want: (full: number, level: number) => number): Point;
}

/** `section` gives the points where the skin crosses a plane, given its normal and a point on it. */
export function pelvis(section: (normal: Point, point: Point) => Point[], waist: number, crotch: number): { front: Half; back: Half } {
  // The middle line, in (z, y): everything on it below the waist.
  const ring = section([1, 0, 0], [0, 0, 0]).filter((p) => p[1] <= waist + 0.02 && p[1] >= crotch - 0.001);
  const cut = (forwards: number): Pair => {
    const near = ring.filter((p) => Math.abs(p[1] - waist) < 0.01);
    return [forwards * Math.max(...near.map((p) => forwards * p[2])), waist];
  };
  const [front, back] = [cut(1), cut(-1)];
  const loop = hull([...ring.filter((p) => p[1] < waist).map((p): Pair => [p[2], p[1]]), front, back]);
  const nearest = (to: Pair) => loop.reduce((best, p, i) => (Math.hypot(p[0] - to[0], p[1] - to[1]) < Math.hypot(loop[best][0] - to[0], loop[best][1] - to[1]) ? i : best), 0);
  const low = loop.reduce((best, p, i) => (p[1] < loop[best][1] ? i : best), 0);
  /** From a waist point to the lowest, the way round that does not pass the other waist point. */
  const walk = (from: Pair, not: Pair): Pair[] => {
    const [a, b] = [nearest(from), nearest(not)];
    for (const step of [1, -1]) {
      const line: Pair[] = [];
      let i = a;
      for (; i !== low && i !== b; i = (i + step + loop.length) % loop.length) line.push(loop[i]);
      if (i === low) return [...line, loop[low]];
    }
    throw new Error("the middle line does not reach underneath");
  };
  const smooth = (a: number, b: number, t: number) => {
    const f = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return f * f * (3 - 2 * f);
  };

  const half = (line: Pair[], forwards: number): Half => {
    // The turn underneath, rounded off: a hull has corners.
    const sharp = lengths(line);
    const count = Math.ceil(sharp[sharp.length - 1] / 0.002);
    let round = Array.from({ length: count + 1 }, (_, i) => along(line, sharp, (i / count) * sharp[sharp.length - 1]).p);
    for (let pass = 0; pass < 60; pass++) {
      round = round.map((p, i): Pair => (i === 0 || i === count ? p
        : [(round[i - 1][0] + 2 * p[0] + round[i + 1][0]) / 4, (round[i - 1][1] + 2 * p[1] + round[i + 1][1]) / 4]));
    }
    line = round;
    const walked = lengths(line);
    const total = walked[walked.length - 1];
    // How far the line reaches forwards and down, together.
    const corner = Math.max(...line.map(([z, y]) => (z - y) * Math.SQRT1_2));
    const rows = Array.from({ length: ROWS + 1 }, (_, j) => {
      const length = (j / ROWS) * total;
      const { p: [z, y] } = along(line, walked, length);
      // The line's direction, taken over a span so that the rows fan out evenly.
      const [a, b] = [along(line, walked, length - 0.012).p, along(line, walked, length + 0.012).p];
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      let way: Pair = [(b[0] - a[0]) / span, (b[1] - a[1]) / span]; // (z, y)
      const level = smooth(crotch + 0.02, crotch + 0.085, y);
      // Outward, square to the line; round the hips, dead level.
      let out: Pair = [way[1], -way[0]];
      if (out[0] * forwards + out[1] * -1 < 0) out = [-out[0], -out[1]];
      out = [out[0] * (1 - level) + forwards * level, out[1] * (1 - level)];
      const size = Math.hypot(...out) || 1;
      out = [out[0] / size, out[1] / size];
      way = [-out[1], out[0]];
      const middle: Point = [0, y, z];
      // Between the legs only what the fabric is wide enough to lie on: not the thighs.
      const joined = smooth(crotch + 0.012, crotch + (forwards < 0 ? BACK_RAMP : 0.045), y); // above where the thighs part
      const reach = 0.04 + 0.4 * joined;
      const behind = 0.015 + 0.19 * joined;
      const beyond = 0.012 + 0.05 * joined; // what stands further out than the middle line
      const points: Pair[] = [[0, 0]];
      for (const p of section([0, way[1], way[0]], middle)) {
        const u = Math.abs(p[0]);
        const w = (p[2] - z) * out[0] + (p[1] - y) * out[1];
        if (u <= reach && w > -behind && w < beyond) points.push([u, w], [-u, w]);
      }
      // The hull's right-hand half, from the middle out and round to the other side.
      const sorted = hull(points).sort((q, r) => q[0] - r[0] || q[1] - r[1]);
      const upper = chain([...sorted].reverse()).filter((q) => q[0] > 0.001).reverse();
      const lower = chain(sorted).filter((q) => q[0] > 0.001).reverse();
      const centre = Math.max(0, upper[0]?.[1] ?? 0);
      const flat: Pair[] = [[0, centre], ...upper, ...lower];
      // Off the hull, square to it.
      const off = flat.map((q, i): Pair => {
        const [a, b] = [flat[Math.max(0, i - 1)], flat[Math.min(flat.length - 1, i + 1)]];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return i === 0 ? [0, q[1] + LIFT] : [q[0] + (-(b[1] - a[1]) / d) * LIFT, q[1] + ((b[0] - a[0]) / d) * LIFT];
      });
      // Where this row reaches the side: its widest point between the legs, and
      // round the hips the middle of the body's depth, which does not jump about.
      const reached = lengths(off);
      const middling = ((front[0] + back[0]) / 2 - z) * out[0];
      const widest = off.reduce((best, q, i) => (q[0] > off[best][0] ? i : best), 0);
      let beside = off.findIndex((q) => q[1] < middling);
      if (beside < 1) beside = widest;
      const full = reached[widest] + (reached[beside] - reached[widest]) * level;
      return { z, y, out, level, line: off, walked: reached, full };
    });
    for (let pass = 0; pass < 8; pass++) {
      const before = rows.map((row) => row.full);
      rows.forEach((row, j) => {
        if (j > 0 && j < ROWS) row.full = (before[j - 1] + 2 * before[j] + before[j + 1]) / 4;
      });
    }
    const point = (j: number, side: number, want: (full: number, level: number) => number): Point => {
      const row = rows[j];
      const asked = want(row.full, row.level);
      const length = Math.min(row.walked[row.walked.length - 1], asked);
      let [u, w] = length > 0 ? along(row.line, row.walked, length).p : row.line[0];
      // Between the legs the fabric is a flat strip of its cut width.
      const flat = Math.max(0, 1 - 2 * row.level);
      u += (asked - u) * flat;
      w += (row.line[0][1] - w) * flat;
      let y = row.y + w * row.out[1], z = row.z + w * row.out[0];
      // In front, a level strip would turn underneath all along one straight
      // line. Taking more off the corner the further out curves it over the mound.
      if (forwards > 0) {
        const past = (z - y) * Math.SQRT1_2 - corner + ROUND * Math.min(1, u / ROUND_AT) ** 2 - ROUND_SOFT;
        const off = past >= ROUND_SOFT ? past : past <= -ROUND_SOFT ? 0 : (past + ROUND_SOFT) ** 2 / (4 * ROUND_SOFT);
        z -= off * Math.SQRT1_2;
        y += off * Math.SQRT1_2;
      }
      return [side * u, y, z];
    };
    return {
      at(down, side, want) {
        // Taken over neighbouring rows, so that a change in the body's width
        // from one row to the next leaves no notch in an edge.
        const near = [-2, -1, 0, 1, 2].map((step) => {
          const at = Math.max(0, Math.min(ROWS, down * ROWS + step));
          const j = Math.min(ROWS - 1, Math.floor(at));
          const [a, b] = [point(j, side, want), point(j + 1, side, want)];
          return a.map((v, k) => v + (b[k] - v) * (at - j));
        });
        return [0, 1, 2].map((k) => near.reduce((sum, p, i) => sum + p[k] * [1, 2, 3, 2, 1][i], 0) / 9) as Point;
      },
    };
  };
  return { front: half(walk(front, back), 1), back: half(walk(back, front), -1) };
}

/** How wide the fabric lies at a flat x: given the half (front or back), x in cm, how far down the half, how wide the body is there and how level. */
export type Width = (front: boolean, x: number, down: number, full: number, level: number) => number;

/**
 * Where each point of a one-piece sheet (one-piece.ts) lies on the body: the
 * front's rows down to its narrowest line, which lies underneath, and the
 * back's on from there. Round the line the two are blended so that no seam shows.
 */
export function layOn(piece: Sewn, taut: ReturnType<typeof pelvis>, width: Width): (flat: [number, number]) => Point {
  const { yCrotch, length } = piece;
  const blend = 1.5; // cm either side of the underneath line
  return ([x, y]) => {
    const side = Math.sign(x) || 1;
    const [df, db] = [Math.max(0, Math.min(1, y / yCrotch)), Math.max(0, Math.min(1, (length - y) / (length - yCrotch)))];
    const k = Math.max(0, Math.min(1, (y - (yCrotch - blend)) / (2 * blend)));
    const front = () => taut.front.at(df, side, (full, level) => width(true, Math.abs(x), df, full, level));
    const back = () => taut.back.at(db, side, (full, level) => width(false, Math.abs(x), db, full, level));
    if (k <= 0) return front();
    if (k >= 1) return back();
    const [f, b] = [front(), back()], w = k * k * (3 - 2 * k);
    return f.map((v, i) => v + (b[i] - v) * w) as Point;
  };
}
