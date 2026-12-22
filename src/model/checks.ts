/** Shape checks that need no picture: does the breast surface fold, crease or lean? */
import type { BodyModel, Shape } from "./body.ts";

type Vec = [number, number, number];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Does the segment p-q pass through the inside of triangle abc? */
function pierces(p: Vec, q: Vec, a: Vec, b: Vec, c: Vec): boolean {
  const d = sub(q, p);
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const h = cross(d, e2);
  const det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return false;
  const s = sub(p, a);
  const u = dot(s, h) / det;
  const k = cross(s, e1);
  const v = dot(d, k) / det;
  const t = dot(e2, k) / det;
  return u > 0 && v > 0 && u + v < 1 && t > 0 && t < 1;
}

/** Torso triangles that the breast form can move. */
export function breastTriangles(model: BodyModel): number[][] {
  const moved = model.breastVertices();
  const out: number[][] = [];
  for (let f = 0; f < model.torso.length; f += 3) {
    const face = [...model.torso.subarray(f, f + 3)];
    if (face.some((v) => moved.has(v))) out.push(face);
  }
  return out;
}

/** Pairs of triangles, sharing no vertex, where one passes through the other. */
export function selfIntersections(positions: Float32Array, faces: number[][]): number {
  const items = faces.map((face) => {
    const p = face.map((v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]] as Vec);
    const lo = [0, 1, 2].map((k) => Math.min(p[0][k], p[1][k], p[2][k]));
    const hi = [0, 1, 2].map((k) => Math.max(p[0][k], p[1][k], p[2][k]));
    return { face, p, lo, hi };
  }).sort((a, b) => a.lo[0] - b.lo[0]);
  let count = 0;
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    for (let j = i + 1; j < items.length && items[j].lo[0] <= a.hi[0]; j++) {
      const b = items[j];
      if (b.lo[1] > a.hi[1] || b.hi[1] < a.lo[1] || b.lo[2] > a.hi[2] || b.hi[2] < a.lo[2]) continue;
      if (a.face.some((v) => b.face.includes(v))) continue;
      const through = (x: typeof a, y: typeof a) => [0, 1, 2].some((e) => pierces(x.p[e], x.p[(e + 1) % 3], y.p[0], y.p[1], y.p[2]));
      if (through(a, b) || through(b, a)) count++;
    }
  }
  return count;
}

/** The sharpest bend between two neighbouring triangles, in degrees. */
export function sharpestBend(positions: Float32Array, faces: number[][]): number {
  const edges = new Map<string, Vec>();
  let worst = 0;
  for (const face of faces) {
    const [a, b, c] = face.map((v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]] as Vec);
    const n = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(...n);
    if (length === 0) continue;
    const unit: Vec = [n[0] / length, n[1] / length, n[2] / length];
    for (let e = 0; e < 3; e++) {
      const key = [face[e], face[(e + 1) % 3]].sort().join();
      const other = edges.get(key);
      if (other) worst = Math.max(worst, (Math.acos(Math.max(-1, Math.min(1, dot(unit, other)))) * 180) / Math.PI);
      else edges.set(key, unit);
    }
  }
  return worst;
}

/** The vertex mirroring each one in the base mesh, across x = 0. */
export function mirrorOf(model: BodyModel, vertex: number): number {
  const { base } = model;
  let best = vertex;
  let distance = Infinity;
  for (const v of model.torso) {
    const d = Math.hypot(base[v * 3] + base[vertex * 3], base[v * 3 + 1] - base[vertex * 3 + 1], base[v * 3 + 2] - base[vertex * 3 + 2]);
    if (d < distance) [best, distance] = [v, d];
  }
  return best;
}

/** Volume of one breast in ml: what the shape encloses beyond its flat chest. */
export function breastVolume(model: BodyModel, positions: Float32Array, shape: Shape): number {
  const flat = model.blend({ ...shape, breast: 0 });
  const enclosed = (p: Float32Array) => {
    let sum = 0;
    for (let f = 0; f < model.torso.length; f += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => {
        const i = model.torso[f + k] * 3;
        return [p[i], p[i + 1], p[i + 2]] as Vec;
      });
      sum += dot(a, cross(b, c)) / 6;
    }
    return sum;
  };
  return ((enclosed(positions) - enclosed(flat)) / 2) * 1e6;
}
