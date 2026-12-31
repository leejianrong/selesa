/**
 * Puts a bikini on a body: each flat piece (patterns.ts) becomes a sheet of its
 * own, fine enough that its edges stay the smooth curves they were drawn as, and
 * laid on the skin by casting rays out from inside the body. Strings are pulled
 * tight between the pieces.
 */
import type { BodyModel } from "./body.ts";
import { layOn, pelvis } from "./fit-bottom.ts";
import { BIKINI_ONE, sewn, type Sewn } from "./one-piece.ts";
import { fitLingerie } from "./fit-lingerie.ts";
import { subdivider } from "./subdivide.ts";
import { crotchVertex } from "./clothing.ts";
import { nippleOf } from "./measure.ts";
import { BIKINIS, edgePoint, type Piece, type Point as Flat } from "./patterns.ts";
import type { Cup } from "./softbody.ts";
import { marginOf, type StyleName } from "./styles.ts";

export type Point = [number, number, number];
export interface Drape {
  /** The fabric, as triangles. */
  positions: Float32Array;
  /** When posed, where each point was at rest: prints and lace are laid out there. */
  place?: Float32Array;
  indices: Uint32Array;
  /** Lines drawn as cords: the bound edges of each piece, and the strings. */
  cords: Point[][];
  /** 1 where a vertex is lace: opaque fabric with a pattern. */
  lace: Float32Array;
  /** Where a bow sits, and the way it faces. */
  bows: { at: Point; out: Point }[];
  /** Gold rings, lying on the fabric where a string meets it. */
  rings?: { at: Point; out: Point; kind?: "bar" | "bead" }[];
}

const STEPS = 40; // a side, so that no edge shows a corner
const LIFT = 0.003; // fabric off the skin
const BAND = 0.025; // height of a bucket of triangles

/**
 * Finds where rays from inside the body leave it: level rays (no y) or rays in a
 * plane across the body (no x), each only among the triangles at that height or
 * that far from the middle.
 */
function caster(positions: Float32Array, triangles: number[]) {
  const bucket = (axis: 0 | 1) => {
    const out = new Map<number, number[]>();
    for (let f = 0; f < triangles.length; f += 3) {
      const at = [0, 1, 2].map((k) => positions[triangles[f + k] * 3 + axis]);
      for (let b = Math.floor(Math.min(...at) / BAND); b <= Math.floor(Math.max(...at) / BAND); b++) {
        if (!out.has(b)) out.set(b, []);
        out.get(b)!.push(f);
      }
    }
    return out;
  };
  const byHeight = bucket(1), bySide = bucket(0);
  /**
   * The farthest or nearest skin along `dir` (a unit vector) from `from`, or the
   * skin nearest a given distance: its distance, and its normal.
   */
  return (from: Point, dir: Point, pick: "farthest" | "nearest" | number, among?: number[]): { t: number; normal: Point } | null => {
    const faces = among ?? (dir[1] === 0 ? byHeight.get(Math.floor(from[1] / BAND)) : bySide.get(Math.floor(from[0] / BAND))) ?? [];
    let found: number | null = null, face = 0;
    for (const f of faces) {
      const [a, b, c] = [triangles[f] * 3, triangles[f + 1] * 3, triangles[f + 2] * 3];
      const e1x = positions[b] - positions[a], e1y = positions[b + 1] - positions[a + 1], e1z = positions[b + 2] - positions[a + 2];
      const e2x = positions[c] - positions[a], e2y = positions[c + 1] - positions[a + 1], e2z = positions[c + 2] - positions[a + 2];
      const px = dir[1] * e2z - dir[2] * e2y, py = dir[2] * e2x - dir[0] * e2z, pz = dir[0] * e2y - dir[1] * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-12) continue;
      const tx = from[0] - positions[a], ty = from[1] - positions[a + 1], tz = from[2] - positions[a + 2];
      const u = (tx * px + ty * py + tz * pz) / det;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t <= 0) continue;
      const better = found === null || (pick === "farthest" ? t > found : pick === "nearest" ? t < found : Math.abs(t - pick) < Math.abs(found - pick));
      if (better) [found, face] = [t, f];
    }
    if (found === null) return null;
    const [a, b, c] = [0, 1, 2].map((k) => triangles[face + k] * 3);
    const [u, v] = [b, c].map((to) => [0, 1, 2].map((k) => positions[to + k] - positions[a + k]));
    const n: Point = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const scale = (Math.sign(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]) || 1) / (Math.hypot(...n) || 1);
    return { t: found, normal: [n[0] * scale, n[1] * scale, n[2] * scale] };
  };
}

/** The skin as the viewer draws it: smoothed by one round of subdivision, arms left out. */
function skinAsDrawn(model: BodyModel, positions: Float32Array) {
  let cached = drawn.get(model);
  if (!cached) {
    const fine = subdivider(model.triangles, model.manifest.vertexCount);
    const onTorso = new Set<string>();
    for (let f = 0; f < model.torso.length; f += 3) onTorso.add(model.torso.subarray(f, f + 3).join());
    const triangles: number[] = [];
    for (let f = 0; f < model.triangles.length; f += 3) {
      if (onTorso.has(model.triangles.subarray(f, f + 3).join())) triangles.push(...fine.triangles.subarray(f * 4, f * 4 + 12));
    }
    drawn.set(model, (cached = { fine, triangles }));
  }
  const skin = cached.fine.apply(positions, 3);
  const { triangles } = cached;
  /** For an upright plane's direction across: the triangles that any such plane cuts. */
  const cutter = (across: Point) => {
    const spans = new Float64Array((triangles.length / 3) * 2);
    for (let f = 0; f < triangles.length; f += 3) {
      const at = [0, 1, 2].map((k) => {
        const v = triangles[f + k] * 3;
        return skin[v] * across[0] + skin[v + 2] * across[2];
      });
      spans[(f / 3) * 2] = Math.min(...at);
      spans[(f / 3) * 2 + 1] = Math.max(...at);
    }
    return (offset: number) => {
      const faces: number[] = [];
      for (let f = 0; f < spans.length; f += 2) if (spans[f] <= offset + 1e-6 && spans[f + 1] >= offset - 1e-6) faces.push((f / 2) * 3);
      return faces;
    };
  };
  // The torso stops short of the tops of the shoulders, so straps need the whole skin.
  /** The triangles cut by a plane, given its normal and a point on it. */
  const section = (normal: Point, point: Point) => {
    const offset = (v: number) => [0, 1, 2].reduce((sum, k) => sum + (skin[v * 3 + k] - point[k]) * normal[k], 0);
    const faces: number[] = [];
    for (let f = 0; f < triangles.length; f += 3) {
      const [a, b, c] = [offset(triangles[f]), offset(triangles[f + 1]), offset(triangles[f + 2])];
      if (Math.min(a, b, c) <= 1e-6 && Math.max(a, b, c) >= -1e-6) faces.push(f);
    }
    return faces;
  };
  /** Where the skin crosses a plane: the ends of each cut triangle's line. */
  const crossings = (normal: Point, point: Point): Point[] => {
    const out: Point[] = [];
    for (const f of section(normal, point)) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [triangles[f + k] * 3, triangles[f + ((k + 1) % 3)] * 3];
        const [u, v] = [a, b].map((i) => (skin[i] - point[0]) * normal[0] + (skin[i + 1] - point[1]) * normal[1] + (skin[i + 2] - point[2]) * normal[2]);
        if (u < 0 === v < 0) continue;
        out.push([0, 1, 2].map((x) => skin[a + x] + (skin[b + x] - skin[a + x]) * (u / (u - v))) as Point);
      }
    }
    return out;
  };
  return { crossings, cast: caster(skin, triangles), castAll: caster(skin, Array.from(cached.fine.triangles)), cutter };
}
const drawn = new WeakMap<BodyModel, { fine: ReturnType<typeof subdivider>; triangles: number[] }>();

/** Where (s, t) of a piece lies on the flat: s across, t down, each 0 to 1. Its edges are the piece's. */
function onPiece(piece: Piece, s: number, t: number): Flat {
  // A triangle has no top edge: its first corner is taken twice.
  const n = piece.corners.length;
  const [top, right, bottom, left] = n === 3 ? [-1, 0, 1, 2] : [0, 1, 2, 3];
  const apex = piece.corners[0];
  const a = top < 0 ? apex : edgePoint(piece, top, s);
  const b = edgePoint(piece, bottom, 1 - s);
  const l = edgePoint(piece, left, 1 - t);
  const r = edgePoint(piece, right, t);
  const [c0, c1, c2, c3] = n === 3
    ? [apex, apex, piece.corners[1], piece.corners[2]]
    : [piece.corners[0], piece.corners[1], piece.corners[2], piece.corners[3]];
  return [0, 1].map((k) => (1 - t) * a[k] + t * b[k] + (1 - s) * l[k] + s * r[k]
    - ((1 - s) * (1 - t) * c0[k] + s * (1 - t) * c1[k] + s * t * c2[k] + (1 - s) * t * c3[k])) as Flat;
}

/** `cups` are the wearer's left (positive x) and right. */
export function drape(model: BodyModel, positions: Float32Array, cups: [Cup, Cup], style: StyleName): Drape {
  const margin = marginOf(style);
  const bikini = BIKINIS.find((b) => b.label.toLowerCase() === style)!; // none for lingerie
  const { cast, castAll, cutter, crossings } = skinAsDrawn(model, positions);
  const at = (v: number): Point => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
  const nipples = [nippleOf(model, positions, 1), nippleOf(model, positions, -1)];
  const under = Math.min(...cups.map((cup) => cup.centre[1] - cup.radii[1])) - 0.004;
  const crotch = at(crotchVertex(model));
  const waist = crotch[1] + 0.105;
  /** The middle of the body, front to back, at a height. */
  const depthAt = (y: number) => {
    const ahead = cast([0, y, 0], [0, 0, 1], "nearest"), behind = cast([0, y, 0], [0, 0, -1], "nearest");
    return ahead && behind ? (ahead.t - behind.t) / 2 : 0;
  };
  const axis = depthAt(under - 0.02);
  /** The skin seen from the body's upright axis, at an angle (0 = front) and height, lifted off it. */
  const outside = (angle: number, y: number, lift = LIFT): Point => {
    const dir: Point = [Math.sin(angle), 0, Math.cos(angle)];
    const hit = cast([0, y, axis], dir, "farthest") ?? { t: 0.1, normal: dir };
    // Off the skin the way the skin faces; level, so that a row stays a row.
    const [nx, , nz] = hit.normal, flat = Math.hypot(nx, nz) || 1;
    return [dir[0] * hit.t + (lift * nx) / flat, y, axis + dir[2] * hit.t + (lift * nz) / flat];
  };
  const angleOf = (x: number, z: number) => Math.atan2(x, z - axis);
  /**
   * The skin of one breast as upright slices, seen from in front and a little to
   * one side. Each slice runs from `top` down and under to `foot`, and is
   * measured along the skin, so that fabric laid on it follows the underside
   * without a step.
   */
  const breast = (side: number, nipple: Point, radius: number, top: number, foot: number, outward = 0.3) => {
    const least = 2 * margin; // always this far to each side, standing out or not
    const length = Math.hypot(outward, 1);
    const ahead: Point = [(side * outward) / length, 0, 1 / length];
    const aside: Point = [side / length, 0, -outward / length];
    const depth = radius; // how far behind the nipple the slices turn
    const cut = cutter(aside);
    const slices = new Map<number, { points: Point[]; walked: number[] } | null>();
    const STEP = 0.004;
    /** The slice `n` steps to the side of the nipple, or null past the breast. */
    const slice = (n: number) => {
      if (slices.has(n)) return slices.get(n)!;
      const from: Point = [nipple[0] + aside[0] * n * STEP - ahead[0] * depth, nipple[1], nipple[2] + aside[2] * n * STEP - ahead[2] * depth];
      const faces = cut(from[0] * aside[0] + from[2] * aside[2]);
      /** Straight ahead, the outermost skin; turning, the skin that carries on from the last. */
      const hitAt = (degrees: number, after?: number): { p: Point; t: number } | null => {
        const turn = (degrees * Math.PI) / 180;
        const dir: Point = [ahead[0] * Math.cos(turn), Math.sin(turn), ahead[2] * Math.cos(turn)];
        // Under a folded breast there is skin behind skin, and belly or hip may lie beyond.
        const hit = cast(from, dir, after ?? "farthest", faces);
        return hit && { p: [0, 1, 2].map((k) => from[k] + dir[k] * hit.t + LIFT * hit.normal[k]) as Point, t: hit.t };
      };
      /** From straight ahead up to the top, or down to where the breast ends. */
      const walk = (step: number) => {
        const points: Point[] = [];
        let { p: last, t } = hitAt(0)!;
        for (let degrees = step; Math.abs(degrees) <= 140; degrees += step) {
          const next = hitAt(degrees, t);
          if (!next) break;
          const { p } = next;
          t = next.t;
          if (step > 0 && p[1] >= top) {
            const f = (top - last[1]) / (p[1] - last[1] || 1);
            points.push([0, 1, 2].map((k) => last[k] + (p[k] - last[k]) * f) as Point);
            break;
          }
          if (step < 0) {
            // The breast ends where its skin turns back up, or drops away down the ribs.
            const back = Math.hypot(p[0] - last[0], p[2] - last[2]);
            // Never far below the breast's lower edge: at the side of the body the
            // ribs slope away and would carry a slice on down to the hip.
            if (p[1] > last[1] + 0.0005 || (p[1] < foot && last[1] - p[1] > 2 * back) || p[1] < foot - 0.02) break;
          }
          points.push((last = p));
        }
        return points;
      };
      const front = hitAt(0)?.p;
      let found: { points: Point[]; walked: number[] } | null = null;
      // The front of the slice has to stand out on the breast, not on the ribs beside it.
      if (front && (Math.abs(n) * STEP <= least || (front[0] - from[0]) * ahead[0] + (front[2] - from[2]) * ahead[2] > 0.35 * depth)) {
        const points = [...walk(2).reverse(), front, ...walk(-2)];
        const walked = [0];
        for (let i = 1; i < points.length; i++) {
          walked.push(walked[i - 1] + Math.hypot(...[0, 1, 2].map((k) => points[i][k] - points[i - 1][k])));
        }
        found = { points, walked };
      }
      slices.set(n, found);
      return found;
    };
    /** How far down the slice a length along it, or a fraction of it, lies. */
    const along = ({ points, walked }: { points: Point[]; walked: number[] }, fraction: number): Point => {
      const at = Math.max(0, Math.min(1, fraction)) * walked[walked.length - 1];
      let i = 1;
      while (i < walked.length - 1 && walked[i] < at) i++;
      const f = (at - walked[i - 1]) / (walked[i] - walked[i - 1] || 1);
      return [0, 1, 2].map((k) => points[i - 1][k] + (points[i][k] - points[i - 1][k]) * f) as Point;
    };
    const middle = slice(0)!;
    // How far out the breast goes to each side.
    const reach = [-1, 1].map((way) => {
      let n = 0;
      while (n < 60 && slice(way * (n + 1))) n++;
      return way * n;
    });
    // The skin is uneven at the edges of a breast: even the slices out side to side,
    // so that a hem laid along them runs in one curve.
    const PARTS = 48;
    let even = Array.from({ length: reach[1] - reach[0] + 1 }, (_, i) =>
      Array.from({ length: PARTS + 1 }, (_, k) => along(slice(reach[0] + i)!, k / PARTS)));
    for (let pass = 0; pass < 12; pass++) {
      even = even.map((row, i) => row.map((p, k) => {
        const [a, b] = [even[Math.max(0, i - 1)][k], even[Math.min(even.length - 1, i + 1)][k]];
        const [c, d] = [row[Math.max(0, k - 1)], row[Math.min(PARTS, k + 1)]];
        const ends = k === 0 || k === PARTS;
        return p.map((v, x) => (ends ? (a[x] + 2 * v + b[x]) / 4 : (a[x] + b[x] + c[x] + d[x] + 4 * v) / 8)) as Point;
      }));
    }
    // Evening out can sink a point into the skin: bring those back out.
    even = even.map((row, i) => {
      const n = (reach[0] + i) * STEP;
      const from: Point = [nipple[0] + aside[0] * n - ahead[0] * depth, nipple[1], nipple[2] + aside[2] * n - ahead[2] * depth];
      const faces = cut(from[0] * aside[0] + from[2] * aside[2]);
      return row.map((p) => {
        // Within the slice's own plane.
        const off = (p[0] - from[0]) * aside[0] + (p[2] - from[2]) * aside[2];
        const to = [0, 1, 2].map((k) => p[k] - from[k] - off * aside[k]) as Point;
        const far = Math.hypot(...to) || 1;
        const hit = cast(from, to.map((v) => v / far) as Point, far, faces);
        const push = hit ? hit.t + LIFT - far : 0;
        // A ray that finds only skin far off has passed the breast by: leave the point be.
        return push > 0 && push < 0.012 ? (p.map((v, k) => v + (to[k] / far) * push) as Point) : p;
      });
    });
    return {
      /** How far the breast goes to the inner and outer side of the nipple. */
      wide: reach.map((n) => Math.abs(n) * STEP),
      /** The length from the top to the foot, and to the nipple, over the middle. */
      height: middle.walked[middle.walked.length - 1],
      rise: middle.walked[middle.points.findIndex((p) => p[1] <= nipple[1])] ?? middle.walked[middle.walked.length - 1] / 2,
      at: (across: number, down: number): Point => {
        const n = Math.max(0, Math.min(even.length - 1, across / STEP - reach[0]));
        const part = Math.max(0, Math.min(1, down)) * PARTS;
        const [i, k] = [Math.min(even.length - 2, Math.floor(n)), Math.min(PARTS - 1, Math.floor(part))];
        const [f, g] = [n - i, part - k];
        return [0, 1, 2].map((x) => (1 - g) * ((1 - f) * even[i][k][x] + f * even[i + 1][k][x])
          + g * ((1 - f) * even[i][k + 1][x] + f * even[i + 1][k + 1][x])) as Point;
      },
    };
  };

  const vertices: number[] = [];
  const indices: number[] = [];
  const cords: Point[][] = [];
  const bows: Drape["bows"] = [];
  const rings: NonNullable<Drape["rings"]> = [];
  const ringAt = (p: Point) => {
    if (!bikini?.rings) return;
    const angle = angleOf(p[0], p[2]);
    rings.push({ at: p, out: [Math.sin(angle), 0, Math.cos(angle)] });
  };
  const lace: number[] = [];
  /**
   * Adds a sheet of fabric, `at` saying where each (s, t) goes, s across and t
   * down, each 0 to 1. `taut` says which points are pulled straight over hollows.
   */
  const mesh = (across: number, down: number, at: (s: number, t: number) => Point, sheer: boolean | ((s: number, t: number) => number) = false, taut?: (p: Point) => boolean, skip?: (s: number, t: number) => boolean) => {
    const first = vertices.length / 3;
    const grid: Point[][] = [];
    for (let j = 0; j <= down; j++) grid.push(Array.from({ length: across + 1 }, (_, i) => at(i / across, j / down)));
    // Fabric under tension bridges hollows: a point inside the line of its
    // neighbours, across or down, is drawn out to it.
    // Fabric that goes all the way round meets itself, and is stretched over the join too.
    const closed = grid.every((row) => Math.hypot(...row[0].map((v, k) => v - row[across][k])) < 0.03);
    // Off the walls of a cleft the two ends of a row can part a little.
    if (closed && taut) for (const row of grid) row[across].splice(0, 3, ...row[0]);
    for (let pass = 0; taut && pass < 80; pass++) {
      for (let j = 0; j <= down; j++) {
        for (let i = 0; i <= across; i++) {
          const p = grid[j][i];
          if (!taut(p)) continue;
          const beside = closed && (i === 0 || i === across) ? [grid[j][across - 1], grid[j][1]] : [grid[j][i - 1], grid[j][i + 1]];
          for (const [a, b] of [beside, [grid[j - 1]?.[i], grid[j + 1]?.[i]]]) {
            if (!a || !b) continue;
            const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2;
            if (Math.hypot(x, z - axis) > Math.hypot(p[0], p[2] - axis)) [p[0], p[2]] = [x, z];
          }
        }
        if (closed) grid[j][across].splice(0, 3, ...grid[j][0]);
      }
    }
    for (const row of grid) for (const point of row) vertices.push(...point); // a fine sheet is too long to spread at once
    for (let n = 0; n < (across + 1) * (down + 1); n++) lace.push(typeof sheer === "function" ? sheer((n % (across + 1)) / across, Math.floor(n / (across + 1)) / down) : sheer ? 1 : 0);
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        if (skip?.((i + 0.5) / across, (j + 0.5) / down)) continue;
        const a = first + j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    return grid;
  };
  /** A sheet as `sheet` would lay it, to try before putting it on. */
  const trial = (at: (s: number, t: number) => Point) => {
    const points: number[] = [], faces: number[] = [];
    for (let j = 0; j <= STEPS; j++) for (let i = 0; i <= STEPS; i++) points.push(...at(i / STEPS, j / STEPS));
    for (let j = 0; j < STEPS; j++) {
      for (let i = 0; i < STEPS; i++) {
        const a = j * (STEPS + 1) + i, c = a + STEPS + 1;
        faces.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    return { positions: Float32Array.from(points), indices: Uint32Array.from(faces) } as Drape;
  };
  /** Binds the edges of a sheet, all round. */
  const bind = (grid: Point[][], foot = true, head = true) => {
    const [across, down] = [grid[0].length - 1, grid.length - 1];
    const [left, right] = [grid.map((row) => row[0]), grid.map((row) => row[across])];
    const bottom = [...grid[down]].reverse();
    if (head && foot) cords.push([...grid[0], ...right, ...bottom, ...left.reverse()]);
    else if (head) cords.push([...left.reverse(), ...grid[0], ...right]);
    else if (foot) cords.push([...right, ...bottom, ...left.reverse()]);
    else cords.push([...left], [...right]);
  };
  /** Adds a piece, `place` saying where each point of the flat goes, and binds its edges. */
  const sheet = (piece: Piece, place: (flat: Flat) => Point, taut = false, across = STEPS, sheer = false, foot = true, head = true, hole?: { s: number; t: number; rs: number; rt: number }) => {
    const inHole = hole && ((s: number, t: number) => ((s - hole.s) / hole.rs) ** 2 + ((t - hole.t) / hole.rt) ** 2 < 1);
    const grid = mesh(across, STEPS, (s, t) => place(onPiece(piece, s, t)), sheer, taut ? () => true : undefined, inHole);
    bind(grid, foot, head);
    if (hole) {
      // The opening's edge is bound, on the sheet as it lies.
      const at = (s: number, t: number): Point => {
        const [x, y] = [s * across, t * STEPS];
        const [i, j] = [Math.min(across - 1, Math.floor(x)), Math.min(STEPS - 1, Math.floor(y))];
        const [f, g] = [x - i, y - j];
        return [0, 1, 2].map((k) => (1 - g) * ((1 - f) * grid[j][i][k] + f * grid[j][i + 1][k]) + g * ((1 - f) * grid[j + 1][i][k] + f * grid[j + 1][i + 1][k])) as Point;
      };
      const ring = Array.from({ length: 49 }, (_, n) => at(hole.s + hole.rs * Math.cos((n / 48) * 2 * Math.PI), hole.t + hole.rt * Math.sin((n / 48) * 2 * Math.PI)));
      cords.push(ring);
    }
    return grid;
  };

  /** A one-piece bottom (one-piece.ts): one sheet from the front waist to the back, with lace where the design has it, and all its edges bound. */
  const sew = (piece: Sewn, place: (flat: Flat) => Point, { laced = false, head = true, foot = true } = {}) => {
    const grid = mesh(48, 110, (s, t) => place(piece.at(s, t)), laced ? piece.lace : false);
    bind(grid, foot, head);
    return grid;
  };

  /** A string pulled tight round the body from one angle to another, at a height that may vary. */
  const round = (from: number, to: number, height: (t: number) => number): Point[] => {
    const count = Math.max(8, Math.ceil(Math.abs(to - from) * 24));
    const skin = Array.from({ length: count + 1 }, (_, i) => outside(from + ((to - from) * i) / count, height(i / count)));
    // Bridge any hollow: a point inside the line of its neighbours is drawn out to it.
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 1; i < count; i++) {
        const mid = [0, 2].map((k) => (skin[i - 1][k] + skin[i + 1][k]) / 2);
        if (Math.hypot(mid[0], mid[1] - axis) > Math.hypot(skin[i][0], skin[i][2] - axis)) [skin[i][0], skin[i][2]] = mid;
      }
    }
    return skin;
  };
  const bowAt = (p: Point) => {
    const angle = angleOf(p[0], p[2]);
    bows.push({ at: p, out: [Math.sin(angle), 0, Math.cos(angle)] });
  };

  if (!bikini) {
    fitLingerie({ style, halter: (side, apex) => halterString(model, positions, side, apex),
      ring: (p) => rings.push({ at: p, out: [Math.sin(angleOf(p[0], p[2])), 0, Math.cos(angleOf(p[0], p[2]))] }), model, positions, cups, nipples, under, crotch: crotch[1], axis, cast, castAll, crossings, outside, angleOf, mesh, bind, sheet, sew, round, cords, bows });
    return { positions: Float32Array.from(vertices), indices: Uint32Array.from(indices), lace: Float32Array.from(lace), cords, bows, rings };
  }

  // The bikini's top.
  if (!bikini.band) {
    const piece = bikini.top.pieces[0];
    const xs = piece.corners.map((c) => c[0]), ys = piece.corners.map((c) => c[1]);
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2, wide = (Math.max(...xs) - Math.min(...xs)) / 2;
    const tall = Math.max(...ys) - Math.min(...ys);
    // Each breast's own lower edge: the lowest level at which the skin below the
    // nipple has come well forward of the ribs. The string under the bust runs there.
    const feet = nipples.map((nipple) => {
      const front = (y: number) => {
        const hit = cast([nipple[0], y, axis], [0, 0, 1], "farthest");
        return hit ? axis + hit.t : -1;
      };
      const ribs = front(under);
      let y = under;
      while (y < nipple[1] - margin && front(y) < ribs + 0.3 * (nipple[2] - ribs)) y += 0.003;
      return y;
    });
    const foot = Math.min(...feet);
    const shrink = bikini.small ?? 1;
    const ends: { inner: Point; outer: Point }[] = [];
    cups.forEach((cup, i) => {
      const side = i === 0 ? 1 : -1;
      const nipple = nipples[i];
      const apex = Math.max(cup.centre[1] + 0.9 * shrink * cup.radii[1], nipple[1] + 0.052 + 0.016 * shrink);
      let skin = breast(side, nipple, cup.radii[0], apex, foot);
      // Sized to the breast, and never so narrow that the covered circle would show outside.
      let half = 0.84 * shrink * cup.radii[0];
      const hides = (h: number) => (skin.rise * h) / skin.height / Math.hypot(1, h / skin.height) >= margin + 0.002;
      let covering = margin;
      while (covering < 3 * cup.radii[0] && !hides(covering)) covering += 0.002;
      half = Math.max(half, covering);
      const place = (on: typeof skin) => ([x, y]: Flat) => {
        const w = (x - centre) / wide;
        const to = w < 0 ? 0 : 1; // across grows outwards, on both breasts
        return on.at(w * Math.max(covering, Math.min(half, on.wide[to])), (y - ys[0]) / tall);
      };
      // Near the side of a narrow body the cup may run out before the covered
      // circle does: only then, face it further out.
      const close = model.torsoVertices.filter((v) =>
        Math.hypot(...[0, 1, 2].map((k) => positions[v * 3 + k] - nipple[k])) < margin);
      for (const outward of [0.4, 0.5, 0.65]) {
        const under = underFabric(model, positions, trial((s, t) => place(skin)(onPiece(piece, s, t))));
        if (close.every(under)) break;
        skin = breast(side, nipple, cup.radii[0], apex, foot, outward);
      }
      // Drawn in to the breast on a side where it is narrower than the cup, so the edge keeps its line.
      const grid = sheet(piece, place(skin));
      const [inner, outer] = [grid[STEPS][0], grid[STEPS][STEPS]].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
      ends.push({ inner, outer });
      ringAt(grid[0][0]);
      ringAt(outer);
      // Up to behind the neck.
      cords.push(halterString(model, positions, side as 1 | -1, grid[0][0], bikini.cross));
    });
    // The string under the bust: between the cups, and from their outer corners round the back.
    const [left, right] = ends;
    cords.push([right.inner, left.inner]); // straight across the gap
    if (bikini.link) rings.push({ at: right.inner.map((v, k) => (v + left.inner[k]) / 2) as Point, out: [0, 0, 1], kind: bikini.link });
    const [a0, b0] = [angleOf(left.outer[0], left.outer[2]), angleOf(right.outer[0], right.outer[2]) + 2 * Math.PI];
    const band = [left.outer, ...round(a0, b0, (t) => left.outer[1] + (right.outer[1] - left.outer[1]) * t).slice(1, -1), right.outer];
    cords.push(band);
    bows.push({ at: band[Math.round(band.length / 2)], out: [0, 0, -1] });
    // The halter strings meet behind the neck, where they are tied.
    bows.push({ at: cords[cords.length - 3].at(-1)!, out: [0, 0, -1] });
  } else {
    const piece = bikini.top.pieces[0];
    const top = Math.max(...cups.map((cup, i) => Math.max(cup.centre[1] + 0.55 * cup.radii[1], nipples[i][1] + 0.052)));
    const reach = 1.85; // radians either side of the front: the sides
    // A twist pinches the band in at the centre front, and leaves an opening below it.
    const pinch = (x: number) => (bikini.keyhole ? 1 - 0.3 * Math.exp(-((x / 3) ** 2)) : 1);
    sheet(piece, ([x, y]) => outside((x / 15) * reach, top - ((6 + (y - 6) * pinch(x) - 1) / 10) * (top - under)), true, 3 * STEPS, false, true, true,
      bikini.keyhole ? { s: 0.5, t: 0.62, rs: 0.04, rt: 0.2 } : undefined);
    const back = round(reach, 2 * Math.PI - reach, () => (top + under) / 2);
    cords.push(back);
    bowAt(back[Math.floor(back.length / 2)]);
  }

  const hips = Math.hypot(...[0, 2].map((k) => outside(Math.PI / 2, waist, 0)[k] - (k === 2 ? axis : 0))) / 0.165;
  const taut = pelvis(crossings, waist, crotch[1]);
  const one = sewn(bikini.bottom ?? BIKINI_ONE);
  // One sheet: widened over the hips in the half of each side nearest the waist, as it was cut.
  const grid = sew(one, layOn(one, taut, (_, x, down) => (x / 100) * (down < 0.5 ? 1 + (hips - 1) * (1 - 2 * down) : 1)));
  // A string over each hip, from the front to the back, tied at the side.
  for (const side of [1, -1]) {
    const [front, back] = [grid[0], grid[grid.length - 1]].map((row) => [row[0], row[row.length - 1]].find((p) => Math.sign(p[0]) === side)!);
    const from = angleOf(front[0], front[2]);
    let to = angleOf(back[0], back[2]);
    if (Math.sign(to) !== side) to += side * 2 * Math.PI;
    const string = round(from, to, (t) => front[1] + (back[1] - front[1]) * t + 0.035 * Math.sin(Math.PI * t));
    cords.push(string);
    bowAt(string[Math.round(string.length * 0.4)]);
    ringAt(front);
    ringAt(back);
  }
  return { positions: Float32Array.from(vertices), indices: Uint32Array.from(indices), lace: Float32Array.from(lace), cords, bows, rings };
}

/**
 * A halter's string: from the point of a triangle straight up to the neck, touching
 * the body only where it stands in the way, then round behind the neck.
 */
function halterString(model: BodyModel, positions: Float32Array, apexSide: 1 | -1, apex: Point, cross = false): Point[] {
  // A crossed halter runs to the neck's far side, and the strings meet behind it.
  const side = (cross ? -apexSide : apexSide) as 1 | -1;
  const { base, torsoVertices, manifest } = model;
  const height = base[manifest.landmarks.nipple * 3 + 1] + 0.19; // where the strings turn round the neck
  const at = (v: number): Point => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
  // Fixed points of the neck, picked on the unshaped body so that they move with it.
  const around = torsoVertices.filter((v) => Math.abs(base[v * 3 + 1] - height) < 0.012 && Math.abs(base[v * 3]) < 0.062);
  const zs = around.filter((v) => Math.abs(base[v * 3]) < 0.01).map((v) => base[v * 3 + 2]);
  const axis = (Math.min(...zs) + Math.max(...zs)) / 2;
  /** The neck's outermost point that way round: 0 is the front, pi / 2 the side. */
  const ring = (angle: number) => {
    const reach = (v: number) => side * base[v * 3] * Math.sin(angle) + (base[v * 3 + 2] - axis) * Math.cos(angle);
    return around.reduce((best, v) => (reach(v) > reach(best) ? v : best));
  };
  const [neckX, neckY, neckZ] = at(ring(0.9));
  const [bottom, middle] = [apex[1] - 0.008, apex[0]];
  const across = (y: number) => middle + (neckX - middle) * Math.min(1, Math.max(0, (y - bottom) / (neckY - bottom)));
  // How far forward the skin comes along the string's way up.
  const skin: [number, number][] = [];
  for (const v of torsoVertices) {
    const [x, y, z] = at(v);
    if (y > bottom - 0.008 && y < neckY && z > positions[ring(Math.PI / 2) * 3 + 2] && Math.abs(x - across(y)) < 0.012) skin.push([y, z]);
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
  const lifted = 0.004;
  const behind = [1.35, 1.8, 2.25, 2.7, Math.PI].map((angle): Point => {
    const [x, y, z] = at(ring(angle));
    return [x + side * Math.sin(angle) * 0.005, y, z + Math.cos(angle) * 0.005];
  });
  behind[behind.length - 1][0] = 0; // the two meet
  return [...taut.map(([y, z]): Point => [across(y), y, z + lifted]), ...behind];
}

/**
 * Whether the skin at a vertex has fabric in front of it: a line out from the
 * skin, the way it faces, meets the drape within a few centimetres.
 */
export function underFabric(model: BodyModel, positions: Float32Array, { positions: fabric, indices }: Drape) {
  const cast = caster(fabric, Array.from(indices));
  const every = Array.from({ length: indices.length / 3 }, (_, i) => i * 3);
  return (v: number): boolean => {
    const normal = [0, 0, 0];
    for (let f = 0; f < model.torso.length; f += 3) {
      const corners = [model.torso[f], model.torso[f + 1], model.torso[f + 2]];
      if (!corners.includes(v)) continue;
      const [a, b, c] = corners.map((i) => positions.subarray(i * 3, i * 3 + 3));
      const [u, w] = [b, c].map((to) => [0, 1, 2].map((k) => to[k] - a[k]));
      for (let k = 0; k < 3; k++) normal[k] += u[(k + 1) % 3] * w[(k + 2) % 3] - u[(k + 2) % 3] * w[(k + 1) % 3];
    }
    const size = Math.hypot(...normal) || 1;
    const dir = normal.map((n) => n / size) as Point;
    const from = dir.map((d, k) => positions[v * 3 + k] - d * 0.001) as Point;
    // In the cleft the skin faces sideways and the fabric spans it, so along the
    // middle line it may be straight in front or behind instead.
    const ways = Math.abs(positions[v * 3]) < 0.008 ? [dir, [0, 0, Math.sign(dir[2])] as Point] : [dir];
    return ways.some((way) => {
      const hit = cast(from, way, "nearest", every);
      return hit !== null && hit.t < 0.05;
    });
  };
}
