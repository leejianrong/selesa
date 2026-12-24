/**
 * Puts a bikini on a body: each flat piece (patterns.ts) becomes a sheet of its
 * own, fine enough that its edges stay the smooth curves they were drawn as, and
 * laid on the skin by casting rays out from inside the body. Strings are pulled
 * tight between the pieces.
 */
import type { BodyModel } from "./body.ts";
import { subdivider } from "./subdivide.ts";
import { crotchVertex } from "./clothing.ts";
import { nippleOf } from "./measure.ts";
import { BIKINIS, edgePoint, type Piece, type Point as Flat } from "./patterns.ts";
import type { Cup } from "./softbody.ts";
import { ALWAYS_COVERED, type StyleName } from "./styles.ts";

export type Point = [number, number, number];
export interface Drape {
  /** The fabric, as triangles. */
  positions: Float32Array;
  indices: Uint32Array;
  /** Lines drawn as cords: the bound edges of each piece, and the strings. */
  cords: Point[][];
  /** Where a bow sits, and the way it faces. */
  bows: { at: Point; out: Point }[];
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
  /** The farthest or nearest skin along `dir` (a unit vector) from `from`: its distance, and its normal. */
  return (from: Point, dir: Point, farthest: boolean): { t: number; normal: Point } | null => {
    const faces = (dir[1] === 0 ? byHeight.get(Math.floor(from[1] / BAND)) : bySide.get(Math.floor(from[0] / BAND))) ?? [];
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
      if (t > 0 && (found === null || (farthest ? t > found : t < found))) [found, face] = [t, f];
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
  return caster(cached.fine.apply(positions, 3), cached.triangles);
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
  const bikini = BIKINIS.find((b) => b.label.toLowerCase() === style)!;
  const cast = skinAsDrawn(model, positions);
  const at = (v: number): Point => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
  const nipples = [nippleOf(model, positions, 1), nippleOf(model, positions, -1)];
  const under = Math.min(...cups.map((cup) => cup.centre[1] - cup.radii[1])) - 0.004;
  const crotch = at(crotchVertex(model));
  const waist = crotch[1] + 0.105;
  /** The middle of the body, front to back, at a height. */
  const depthAt = (y: number) => {
    const ahead = cast([0, y, 0], [0, 0, 1], false), behind = cast([0, y, 0], [0, 0, -1], false);
    return ahead && behind ? (ahead.t - behind.t) / 2 : 0;
  };
  const axis = depthAt(under - 0.02);
  /** The skin seen from the body's upright axis, at an angle (0 = front) and height, lifted off it. */
  const outside = (angle: number, y: number, lift = LIFT): Point => {
    const dir: Point = [Math.sin(angle), 0, Math.cos(angle)];
    const hit = cast([0, y, axis], dir, true) ?? { t: 0.1, normal: dir };
    // Off the skin the way the skin faces; level, so that a row stays a row.
    const [nx, , nz] = hit.normal, flat = Math.hypot(nx, nz) || 1;
    return [dir[0] * hit.t + (lift * nx) / flat, y, axis + dir[2] * hit.t + (lift * nz) / flat];
  };
  const angleOf = (x: number, z: number) => Math.atan2(x, z - axis);
  /**
   * The skin seen from in front and a little to one side: `across` from a point,
   * so that a shape laid on this way looks from there as it was drawn.
   */
  const facing = (side: number, through: Point, across: number, y: number): Point | null => {
    const length = Math.hypot(0.3, 1);
    const dir: Point = [(side * 0.3) / length, 0, 1 / length];
    const from: Point = [through[0] + (side * across) / length - dir[0] * 0.5, y, through[2] - (across * 0.3) / length - dir[2] * 0.5];
    const hit = cast(from, dir, true);
    if (!hit) return null; // past the body altogether
    const [nx, , nz] = hit.normal, flat = Math.hypot(nx, nz) || 1;
    return [from[0] + dir[0] * hit.t + (LIFT * nx) / flat, y, from[2] + dir[2] * hit.t + (LIFT * nz) / flat];
  };

  const vertices: number[] = [];
  const indices: number[] = [];
  const cords: Point[][] = [];
  const bows: Drape["bows"] = [];
  /** Adds a piece, `place` saying where each point of the flat goes, and binds its edges. */
  const sheet = (piece: Piece, place: (flat: Flat) => Point, taut = false, across = STEPS) => {
    const first = vertices.length / 3;
    const grid: Point[][] = [];
    for (let j = 0; j <= STEPS; j++) {
      grid.push([]);
      for (let i = 0; i <= across; i++) {
        const p = place(onPiece(piece, i / across, j / STEPS));
        grid[j].push(p);
      }
    }
    // Fabric under tension bridges hollows: a point inside the line of its
    // neighbours, across or down, is drawn out to it.
    for (let pass = 0; taut && pass < 80; pass++) {
      for (let j = 0; j <= STEPS; j++) {
        for (let i = 0; i <= across; i++) {
          const p = grid[j][i];
          for (const [a, b] of [[grid[j][i - 1], grid[j][i + 1]], [grid[j - 1]?.[i], grid[j + 1]?.[i]]]) {
            if (!a || !b) continue;
            const x = (a[0] + b[0]) / 2, z = (a[2] + b[2]) / 2;
            if (Math.hypot(x, z - axis) > Math.hypot(p[0], p[2] - axis)) [p[0], p[2]] = [x, z];
          }
        }
      }
    }
    vertices.push(...grid.flat(2));
    for (let j = 0; j < STEPS; j++) {
      for (let i = 0; i < across; i++) {
        const a = first + j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    cords.push([...grid[0], ...grid.map((row) => row[across]), ...[...grid[STEPS]].reverse(), ...grid.map((row) => row[0]).reverse()]);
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

  // The top.
  if (style === "triangle") {
    const piece = bikini.top.pieces[0];
    const xs = piece.corners.map((c) => c[0]), ys = piece.corners.map((c) => c[1]);
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2, wide = (Math.max(...xs) - Math.min(...xs)) / 2;
    const tall = Math.max(...ys) - Math.min(...ys);
    // Each breast's own lower edge: the lowest level at which the skin below the
    // nipple has come well forward of the ribs. The string under the bust runs there.
    const feet = cups.map((_, i) => {
      const nipple = nipples[i];
      const front = (y: number) => facing(i === 0 ? 1 : -1, nipple, 0, y)?.[2] ?? -1;
      const ribs = front(under);
      let y = under;
      while (y < nipple[1] - ALWAYS_COVERED && front(y) < ribs + 0.3 * (nipple[2] - ribs)) y += 0.003;
      return y;
    });
    const foot = Math.min(...feet);
    cups.forEach((cup, i) => {
      const side = i === 0 ? 1 : -1;
      const nipple = nipples[i];
      const apex = Math.max(cup.centre[1] + 0.9 * cup.radii[1], nipple[1] + 0.068);
      const rise = apex - nipple[1], height = apex - foot;
      // Sized to the breast, and never so narrow that the covered circle would show outside.
      let half = 0.84 * cup.radii[0];
      while (half < 3 * cup.radii[0] && (rise * half) / height / Math.hypot(1, half / height) < ALWAYS_COVERED + 0.002) half += 0.002;
      sheet(piece, ([x, y]) => {
        const at = apex - ((y - ys[0]) / tall) * height;
        const across = ((x - centre) / wide) * half;
        // Where the flat reaches past the breast, the fabric ends where the skin turns back.
        const middle = facing(side, nipple, 0, at)!;
        for (let k = 40; k > 0; k--) {
          const p = facing(side, nipple, (across * k) / 40, at);
          if (p && p[2] > middle[2] - 0.7 * cup.radii[0]) return p;
        }
        return middle;
      });
      // Up to behind the neck.
      const halter = halterString(model, positions, side as 1 | -1, [nipple[0], apex, nipple[2]]);
      cords.push(halter);
    });
    const band = round(-Math.PI, Math.PI, () => foot);
    cords.push(band);
    bows.push({ at: band[0], out: [0, 0, -1] });
    bows.push({ at: cords[cords.length - 2].at(-1)!, out: [0, 0, -1] });
  } else {
    const piece = bikini.top.pieces[0];
    const top = Math.max(...cups.map((cup, i) => Math.max(cup.centre[1] + 0.55 * cup.radii[1], nipples[i][1] + 0.052)));
    const reach = 1.85; // radians either side of the front: the sides
    sheet(piece, ([x, y]) => outside((x / 15) * reach, top - ((y - 1) / 10) * (top - under)), true, 3 * STEPS);
    const back = round(reach, 2 * Math.PI - reach, () => (top + under) / 2);
    cords.push(back);
    bowAt(back[Math.floor(back.length / 2)]);
  }

  // The bottom. Each half hangs from the waist and passes down under the body: the
  // flat's height is measured along the skin of the middle line.
  const origin: Point = [0, crotch[1] + 0.055, depthAt(crotch[1] + 0.055)];
  const skinAt = (x: number, turn: number): Point => {
    const dir: Point = [0, Math.sin(turn), Math.cos(turn)];
    const hit = cast([x, origin[1], origin[2]], dir, false);
    let reach = (hit?.t ?? 0.08) + LIFT;
    // Between the legs a ray can pass the body by and go on down to a thigh.
    if (dir[1] < 0) reach = Math.min(reach, (origin[1] - crotch[1] + 0.004) / -dir[1]);
    return [x, origin[1] + dir[1] * reach, origin[2] + dir[2] * reach];
  };
  const hips = Math.hypot(...[0, 2].map((k) => outside(Math.PI / 2, waist, 0)[k] - (k === 2 ? axis : 0))) / 0.165;
  const corners: Record<string, [Point, Point]> = {};
  for (const [name, part, forwards] of [["front", bikini.front, true], ["back", bikini.back, false]] as const) {
    // The profile from the waist to underneath, as turns and the length walked to each.
    const profile: [number, number][] = [];
    let walked = 0, last: Point | null = null;
    for (let i = -20; i <= 90; i += 2) {
      const degrees = forwards ? -i : 180 + i;
      const turn = (degrees * Math.PI) / 180;
      const p = skinAt(0, turn);
      if (p[1] > waist) continue;
      if (last) walked += Math.hypot(p[1] - last[1], p[2] - last[2]);
      profile.push([walked, turn]);
      last = p;
    }
    const turnAt = (length: number) => {
      const i = Math.max(1, profile.findIndex(([l]) => l >= length));
      const [[l0, a0], [l1, a1]] = [profile[i - 1], profile[i] ?? profile[i - 1]];
      return l1 === l0 ? a0 : a0 + ((a1 - a0) * (length - l0)) / (l1 - l0);
    };
    const deep = Math.max(...part.pieces[0].corners.map((c) => c[1]));
    const grid = sheet(part.pieces[0], ([x, y]) => skinAt((x / 100) * (y < deep / 2 ? 1 + (hips - 1) * (1 - (2 * y) / deep) : 1),
      turnAt(Math.max(0, Math.min(1, y / deep)) * walked)));
    corners[name] = [grid[0][0], grid[0][STEPS]];
  }
  // A string over each hip, from the front to the back, tied at the side.
  for (const side of [1, -1]) {
    const [front, back] = ["front", "back"].map((name) => corners[name].find((p) => Math.sign(p[0]) === side)!);
    const from = angleOf(front[0], front[2]);
    let to = angleOf(back[0], back[2]);
    if (Math.sign(to) !== side) to += side * 2 * Math.PI;
    const string = round(from, to, (t) => front[1] + (back[1] - front[1]) * t + 0.012 * Math.sin(Math.PI * t));
    cords.push(string);
    bowAt(string[Math.round(string.length * 0.4)]);
  }
  return { positions: Float32Array.from(vertices), indices: Uint32Array.from(indices), cords, bows };
}

/**
 * A halter's string: from the point of a triangle straight up to the neck, touching
 * the body only where it stands in the way, then round behind the neck.
 */
function halterString(model: BodyModel, positions: Float32Array, side: 1 | -1, apex: Point): Point[] {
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
