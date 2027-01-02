/**
 * Puts the lingerie (lingerie.ts) on a body. A top is fabric wrapped round the
 * body between a neckline and a hem, each a height at every angle; briefs are the
 * flat pieces themselves, bent over the hips and under.
 */
import { layOn, pelvis } from "./fit-bottom.ts";
import { BRIEFS_ONE, sewn, type Sewn } from "./one-piece.ts";
import type { BodyModel } from "./body.ts";
import type { Point } from "./drape.ts";
import type { Piece, Point as Flat } from "./patterns.ts";
import type { Cup } from "./softbody.ts";
import type { StyleName } from "./styles.ts";

export interface Kit {
  style: StyleName;
  model: BodyModel;
  positions: Float32Array;
  cups: [Cup, Cup];
  nipples: number[][];
  /** The height under the breasts, the lowest point between the legs, and the body's upright axis (its z). */
  under: number;
  crotch: number;
  axis: number;
  cast: (from: Point, dir: Point, pick: "farthest" | "nearest" | number, among?: number[]) => { t: number; normal: Point } | null;
  /** Where the skin crosses a plane. */
  crossings: (normal: Point, point: Point) => Point[];
  /** As `cast`, against all of the skin, shoulders and all. */
  castAll: Kit["cast"];
  outside: (angle: number, y: number, lift?: number) => Point;
  angleOf: (x: number, z: number) => number;
  mesh: (across: number, down: number, at: (s: number, t: number) => Point, sheer?: boolean, taut?: (p: Point) => boolean, skip?: (s: number, t: number) => boolean) => Point[][];
  /** A halter's string, from a point on a cup up to behind the neck. */
  halter: (side: 1 | -1, apex: Point) => Point[];
  /** A gold ring (a clip) lying on the fabric. */
  ring: (at: Point) => void;
  bind: (grid: Point[][]) => void;
  sew: (piece: Sewn, place: (flat: Flat) => Point, how?: { laced?: boolean; head?: boolean; foot?: boolean }) => Point[][];
  sheet: (piece: Piece, place: (flat: Flat) => Point, taut?: boolean, across?: number, sheer?: boolean, foot?: boolean, head?: boolean) => Point[][];
  round: (from: number, to: number, height: (t: number) => number) => Point[];
  cords: Point[][];
  bows: { at: Point; out: Point }[];
}

const { PI } = Math;
const smooth = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function fitLingerie(kit: Kit) {
  const { style, nipples, cups, under, crotch, axis, outside, angleOf, castAll, mesh, bind, cords } = kit;
  const nipple = (nipples[0][1] + nipples[1][1]) / 2;
  /** The angle round to a nipple. */
  const out = Math.max(0.3, (angleOf(nipples[0][0], nipples[0][2]) - angleOf(nipples[1][0], nipples[1][2])) / 2);
  /** The top of a cup: well above the nipple, and most of the way up the breast. */
  const high = Math.max(...cups.map((cup) => cup.centre[1] + 0.75 * cup.radii[1]), nipple + 0.075);

  /**
   * Fabric round the body from one angle to another (0 is the front), between
   * `top` and `bottom`, with its edges bound where asked. It bridges hollows
   * from the breasts up, and follows the waist below.
   */
  const wrap = (from: number, to: number, top: (a: number) => number, bottom: (a: number) => number,
    { sheer = false, lift = 0.0045 as number | ((t: number) => number), edges = [true, true], over = false, holes = [] as { s: number; t: number; rs: number; rt: number }[] } = {}) => {
    const across = Math.max(8, Math.ceil(Math.abs(to - from) * 45));
    const deepest = Math.max(...Array.from({ length: 9 }, (_, i) => {
      const a = from + ((to - from) * i) / 8;
      return top(a) - bottom(a);
    }));
    const down = Math.max(4, Math.ceil(deepest / 0.0045));
    const grid = mesh(across, down, (s, t) => {
      const a = from + (to - from) * s;
      return outside(a, top(a) + (bottom(a) - top(a)) * t, typeof lift === "number" ? lift : lift(t));
    // What hangs over briefs bridges hollows all the way down, or they show through.
    }, sheer, (p) => over || p[1] > under - 0.012,
    (s, t) => holes.some((h) => ((s - h.s) / h.rs) ** 2 + ((t - h.t) / h.rt) ** 2 < 1));
    // An opening is bound all round, on the sheet as it lies.
    for (const h of holes) {
      const at = (s: number, t: number): Point => {
        const [x, y] = [s * across, t * down];
        const [i, j] = [Math.min(across - 1, Math.floor(x)), Math.min(down - 1, Math.floor(y))];
        const [f, g] = [x - i, y - j];
        return [0, 1, 2].map((k) => (1 - g) * ((1 - f) * grid[j][i][k] + f * grid[j][i + 1][k]) + g * ((1 - f) * grid[j + 1][i][k] + f * grid[j + 1][i + 1][k])) as Point;
      };
      cords.push(Array.from({ length: 49 }, (_, n) => at(h.s + h.rs * Math.cos((n / 48) * 2 * PI), h.t + h.rt * Math.sin((n / 48) * 2 * PI))));
    }
    if (edges[0]) cords.push(grid[0]);
    if (edges[1]) cords.push(grid[down]);
    return grid;
  };

  /**
   * A strap from one point of the fabric, up over the shoulder, to another: pulled
   * tight, so it touches the body only where the body is in the way.
   */
  const strap = (side: number, from: Point, to: Point) => {
    const middle: Point = [side * 0.075, Math.min(from[1], to[1]) - 0.03, axis];
    const turn = (p: Point) => Math.atan2(p[2] - axis, p[1] - middle[1]); // 0 is up, pi / 2 the front
    const [a0, a1] = [turn(from), turn(to)];
    const count = 60;
    let last: number | null = null; // the distance to the skin at the step before
    const path = Array.from({ length: count + 1 }, (_, i): Point => {
      const s = i / count;
      const a = a0 + (a1 - a0) * s;
      // Across: straight from the fabric to the shoulder, over it, and down again.
      const x = s < 0.5 ? from[0] + (middle[0] - from[0]) * smooth(0, 0.5, s) : middle[0] + (to[0] - middle[0]) * smooth(0.5, 1, s);
      const dir: Point = [0, Math.cos(a), Math.sin(a)];
      // Outermost at the start, then the skin that carries on from the step before:
      // under a breast there is skin behind skin.
      const hit = castAll([x, middle[1], axis], dir, last ?? "farthest");
      last = hit?.t ?? last;
      const reach = (last ?? 0.1) + 0.004;
      return [x, middle[1] + dir[1] * reach, axis + dir[2] * reach];
    });
    path[0] = from;
    path[count] = to;
    // Pull it tight: each point stays at its angle and only ever moves further
    // out, to the line between its neighbours, so it cannot be drawn into the skin.
    const reach = path.map((p) => Math.hypot(p[1] - middle[1], p[2] - axis));
    const half = Math.cos((a1 - a0) / count);
    for (let pass = 0; pass < 200; pass++) {
      for (let i = 1; i < count; i++) {
        reach[i] = Math.max(reach[i], (2 * reach[i - 1] * reach[i + 1] * half) / (reach[i - 1] + reach[i + 1]));
      }
    }
    for (let i = 1; i < count; i++) {
      const a = turn(path[i]);
      path[i] = [path[i][0], middle[1] + Math.cos(a) * reach[i], axis + Math.sin(a) * reach[i]];
    }
    cords.push(path);
  };
  /** A strap on each side, from the front at an angle and height to the back at another. */
  const straps = (front: (side: number) => Point, back: (side: number) => Point) => {
    for (const side of [1, -1]) strap(side, front(side), back(side));
  };
  /** The point of a sheet's top edge at an angle, the sheet running from one angle to another. */
  const topAt = (grid: Point[][], from: number, to: number, angle: number) =>
    grid[0][Math.round(Math.max(0, Math.min(1, (angle - from) / (to - from))) * (grid[0].length - 1))];

  /** Briefs, or the foot of a bodysuit: one sheet (one-piece.ts), its waist edges at `waist`. `covered` when something hangs over the waist, which then needs no binding of its own. */
  const briefs = (waist: number, covered = false) => {
    const taut = pelvis(kit.crossings, waist, crotch);
    const one = sewn(BRIEFS_ONE);
    // At the hips the flat is stretched to reach the side; between the legs it keeps its width.
    kit.sew(one, layOn(one, taut, (front, x, _, full, level) => x * (0.01 + (full / (front ? one.wideFront : one.wideBack) - 0.01) * level)),
      { laced: true, head: !covered, foot: !covered });
  };

  /** The underwire bra: lace cups, a band with an opening at each side, and double halter straps. */
  const underwireTop = () => {
    const side = out + 0.85;
    const cupsOn = [1, -1].map((way) => {
      // Round balconette cups with a scalloped lace edge, their tops over the nipples.
      const top = (a: number) => {
        const t = Math.min(1, Math.abs(a) / side);
        const dome = under + 0.72 * (high - under) * Math.pow(Math.sin(PI * (0.12 + 0.76 * t)), 0.55);
        return dome + 0.0035 * Math.abs(Math.sin(Math.abs(a) * 17));
      };
      const cup = wrap(0, way * side, top, () => under, { sheer: true, edges: [false, false] });
      bind(cup);
      return cup;
    });
    // The band under the cups, with an opening at one side, as in the reference.
    const [width, from] = [2 * PI, -PI];
    const holes = [1].map((way) => ({ s: (way * (PI / 2 + 0.05) - from) / width, t: 0.5, rs: 0.032, rt: 0.3 }));
    wrap(-PI, PI, () => under + 0.004, () => under - 0.06, { holes });
    for (const way of [1, -1] as const) {
      const cup = cupsOn[way > 0 ? 0 : 1];
      // Double halter straps from the inner top of each cup to behind the neck.
      for (const at of [0.55, 0.85]) cords.push(kit.halter(way, topAt(cup, 0, way * side, way * out * at)));
    }
    briefs(crotch + 0.105);
  };
  if (style === "underwire") {
    underwireTop();
    briefs(crotch + 0.105);
  } else if (style === "garter") {
    underwireTop();
    // Solid briefs, with a waistband and a lace skirt over them, and a garter strap on each thigh.
    briefs(crotch + 0.105, true);
    const [rim, skirtTop, hem] = [crotch + 0.152, crotch + 0.118, crotch - 0.012];
    wrap(-PI, PI, () => rim, () => skirtTop, { lift: 0.008, over: true });
    wrap(-PI, PI, () => skirtTop, (a) => hem + 0.0045 * Math.abs(Math.sin(a * 30)), { sheer: true, over: true, lift: (t) => 0.008 + 0.05 * t * t });
    for (const way of [1, -1]) {
      for (const angle of [1.25, 1.95]) {
        const line = Array.from({ length: 24 }, (_, i): Point => {
          const t = i / 23;
          return outside(way * angle, skirtTop - (skirtTop - (crotch - 0.15)) * t, 0.006);
        });
        cords.push(line);
        kit.ring(line[line.length - 1]);
      }
    }
  } else if (style === "bralette") {
    const side = out + 0.95;
    const cupsOn = [1, -1].map((way) => {
      // Two soft triangles that meet in the middle, their points over the nipples.
      const top = (a: number) => {
        const at = Math.abs(a);
        return at < out
          ? under + (high - under) * Math.pow(at / out, 0.6)
          : high - (high - under) * Math.pow(Math.min(1, (at - out) / (side - out)), 1.7);
      };
      const cup = wrap(0, way * side, top, () => under, { edges: [false, false] });
      bind(cup);
      return cup;
    });
    const band = wrap(-PI, PI, () => under, () => under - 0.048, { sheer: true });
    straps((way) => topAt(cupsOn[way > 0 ? 0 : 1], 0, way * side, way * out), (way) => topAt(band, -PI, PI, way * (PI - 0.55)));
    briefs(crotch + 0.105);
  } else if (style === "camisole") {
    const neck = (a: number) => high - (Math.cos(a) > 0 ? 0.016 : 0.045) * Math.cos(a) ** 2;
    const hem = crotch + 0.08;
    const body = wrap(-PI, PI, neck, () => hem + 0.05, { lift: 0.009, edges: [true, false], over: true });
    wrap(-PI, PI, () => hem + 0.05, () => hem, { sheer: true, lift: 0.009, over: true });
    straps((way) => topAt(body, -PI, PI, way * out), (way) => topAt(body, -PI, PI, way * (PI - out)));
    briefs(hem + 0.008, true);
  } else {
    const hips = crotch + 0.09;
    const beside = high - 0.02; // under the arms
    /** A V: down to the nipples' height in the middle, well above them beside it. */
    const neck = (a: number) => {
      const at = Math.abs(a);
      return at < out
        ? nipple - 0.008 + (high + 0.008 - nipple) * Math.pow(at / out, 1.15)
        : high - (high - beside) * smooth(out, PI / 2, at);
    };
    const split = under - 0.004;
    const bodice = wrap(-PI / 2, PI / 2, neck, () => split, { edges: [true, false] });
    wrap(-0.6, 0.6, () => split, () => hips, { lift: 0.009, edges: [false, false], over: true });
    for (const way of [1, -1]) wrap(way * 0.6, way * (PI / 2 + 0.04), () => split, () => hips, { sheer: true, lift: 0.009, over: true });
    const scoop = (a: number) => beside - 0.07 * Math.cos(a) ** 2;
    // Over the front's edges at the sides: it stands further off the skin.
    const [left, right] = [PI / 2 - 0.05, (3 * PI) / 2 + 0.05];
    const back = wrap(left, right, scoop, () => hips, { sheer: true, lift: 0.009, over: true });
    straps((way) => topAt(bodice, -PI / 2, PI / 2, way * out),
      (way) => topAt(back, left, right, way > 0 ? PI - 0.55 : PI + 0.55));
    briefs(hips + 0.008, true);
  }
}
