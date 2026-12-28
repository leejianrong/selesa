/**
 * A soft-body solve of the two breasts (ADR-0011): tetrahedra between the
 * flattened chest and the skin, held at the chest, under gravity, optionally held
 * in a cup. Position-based (XPBD) with a Neo-Hookean material that keeps volume.
 * The values are chosen to look plausible; nothing here was measured.
 */
import type { BodyModel } from "./body.ts";
import { relax } from "./breast.ts";
import { breastTriangles, selfIntersections } from "./checks.ts";
import { nippleOf, sideVolumes } from "./measure.ts";
import { DEFAULT_STYLE, MOST_PUSH, STYLES, type Style } from "./styles.ts";

export interface Material {
  /** Shear stiffness of the tissue, Pa. */
  shear: number;
  /** Resistance to changing volume, Pa. */
  bulk: number;
  /** kg per cubic metre. */
  density: number;
  /** How strongly the skin keeps the length of its edges, N/m. */
  skin: number;
}

export const TISSUE: Material = { shear: 900, bulk: 250000, density: 950, skin: 40 };

const LAYERS = 3;
/** Shallower than this and a point belongs to the chest, which does not move. */
const EDGE = 0.004;
/** Each breast keeps this far to its own side, metres. */
const MIDLINE = 0.002;
/** Rounds of evening out after which a crossing is left as it is. */
const MOST_UNCROSSING = 600;
/** How far round a nipple an eased cup leaves the skin's own shape alone, metres. */
const CARRIED = 0.035;

export interface SoftBody {
  count: number;
  /** Today's shape: every particle, x y z. */
  shape: Float64Array;
  free: Uint8Array;
  tets: Int32Array;
  edges: Int32Array;
  /** Which particle is on the skin for a mesh vertex. */
  skin: Map<number, number>;
  /** Which particle is on the chest beneath a mesh vertex. */
  chest: Map<number, number>;
}

export function softBody(model: BodyModel, positions: Float32Array, flat: Float32Array): SoftBody {
  const depth = (v: number) => Math.hypot(...[0, 1, 2].map((k) => positions[v * 3 + k] - flat[v * 3 + k]));
  const deep = new Set(model.torsoVertices.filter((v) => depth(v) > EDGE));
  const points: number[] = [];
  const free: number[] = [];
  const columns = new Map<number, number[]>();
  const column = (v: number) => {
    let found = columns.get(v);
    if (found) return found;
    found = [];
    for (let layer = 0; layer <= LAYERS; layer++) {
      // A rim point is one particle at every depth.
      if (layer > 0 && !deep.has(v)) { found.push(found[0]); continue; }
      const t = layer / LAYERS;
      found.push(free.length);
      for (let k = 0; k < 3; k++) {
        const skin = positions[v * 3 + k];
        points.push(deep.has(v) ? flat[v * 3 + k] * (1 - t) + skin * t : skin);
      }
      free.push(layer > 0 && deep.has(v) ? 1 : 0);
    }
    columns.set(v, found);
    return found;
  };

  const tets: number[] = [];
  const edges = new Map<string, [number, number]>();
  const { torso } = model;
  for (let f = 0; f < torso.length; f += 3) {
    const face = [torso[f], torso[f + 1], torso[f + 2]];
    if (!face.some((v) => deep.has(v))) continue;
    // Splitting every prism by vertex order makes neighbours agree on their shared faces.
    const [a, b, c] = face.sort((x, y) => x - y).map(column);
    for (let l = 0; l < LAYERS; l++) {
      for (const tet of [[a[l], b[l], c[l], c[l + 1]], [a[l], b[l], b[l + 1], c[l + 1]], [a[l], a[l + 1], b[l + 1], c[l + 1]]]) {
        if (new Set(tet).size === 4) tets.push(...tet);
      }
    }
    const top = [a[LAYERS], b[LAYERS], c[LAYERS]];
    for (let k = 0; k < 3; k++) {
      const [i, j] = [top[k], top[(k + 1) % 3]].sort((x, y) => x - y);
      edges.set(`${i} ${j}`, [i, j]);
    }
  }

  const skin = new Map<number, number>();
  const chest = new Map<number, number>();
  for (const [v, ids] of columns) {
    skin.set(v, ids[LAYERS]);
    chest.set(v, ids[0]);
  }
  return {
    count: free.length, shape: Float64Array.from(points), free: Uint8Array.from(free),
    tets: Int32Array.from(tets), edges: Int32Array.from([...edges.values()].flat()), skin, chest,
  };
}

/** A smooth rigid cup: part of an ellipsoid turned to face the way the chest does. */
export interface Cup {
  centre: [number, number, number];
  /** Unit vector out of the chest, level. */
  out: [number, number];
  /** Half width, half height, depth in metres. */
  radii: [number, number, number];
  /** Above this height the breast is bare of the cup. */
  neckline: number;
  particles: number[];
  /** 1 or -1 when the cup stops at the midline, on that side of it; 0 otherwise. */
  wall: number;
}

interface Rest { inverse: Float64Array; volume: Float64Array; lengths: Float64Array; weight: Float64Array }

function measureRest(body: SoftBody, at: Float64Array, material: Material): Rest {
  const n = body.tets.length / 4;
  const inverse = new Float64Array(n * 9);
  const volume = new Float64Array(n);
  const mass = new Float64Array(body.count);
  for (let t = 0; t < n; t++) {
    const [i, j, k, l] = body.tets.subarray(t * 4, t * 4 + 4);
    const m: number[] = [];
    for (const p of [j, k, l]) for (let d = 0; d < 3; d++) m.push(at[p * 3 + d] - at[i * 3 + d]);
    const [a, b, c, d, e, f, g, h, q] = m; // columns (a b c), (d e f), (g h q)
    const det = a * (e * q - f * h) - d * (b * q - c * h) + g * (b * f - c * e);
    const size = Math.abs(det) / 6;
    if (size < 2e-10) continue; // a sliver at the rim carries nothing
    volume[t] = size;
    // Rows of the inverse.
    inverse.set([
      (e * q - f * h) / det, (f * g - d * q) / det, (d * h - e * g) / det,
      (c * h - b * q) / det, (a * q - c * g) / det, (b * g - a * h) / det,
      (b * f - c * e) / det, (c * d - a * f) / det, (a * e - b * d) / det,
    ], t * 9);
    for (const p of [i, j, k, l]) mass[p] += (material.density * size) / 4;
  }
  const lengths = new Float64Array(body.edges.length / 2);
  for (let e = 0; e < lengths.length; e++) {
    const i = body.edges[e * 2] * 3, j = body.edges[e * 2 + 1] * 3;
    lengths[e] = Math.hypot(at[i] - at[j], at[i + 1] - at[j + 1], at[i + 2] - at[j + 2]);
  }
  const weight = new Float64Array(body.count);
  for (let p = 0; p < body.count; p++) weight[p] = body.free[p] && mass[p] > 0 ? 1 / mass[p] : 0;
  return { inverse, volume, lengths, weight };
}

export interface Settle { steps?: number; gravity?: number; cups?: Cup[]; from?: Float64Array }

/**
 * The body whose unloaded shape is `rest`, ready to move: `step` takes it on by
 * `dt` seconds under a gravity (m/s^2, downwards), the cups `closed` so far (0 to
 * 1), keeping a share of its speed. With the chest leaning forward by `lean`
 * (radians), gravity pulls the breast forward too, as it hangs when bent over.
 */
export function stepper(body: SoftBody, rest: Float64Array, material: Material, from: Float64Array = rest, cups: Cup[] = []) {
  const { inverse, volume, lengths, weight } = measureRest(body, rest, material);
  const x = from.slice();
  const before = x.slice();
  const velocity = new Float64Array(x.length);
  const g = new Float64Array(12);
  const F = new Float64Array(9);
  const cof = new Float64Array(9);
  const gamma = 1 + material.shear / material.bulk;
  let dt = 0; // of the step being taken
  const ids = [0, 0, 0, 0];

  /** Moves the four corners along the gradient of a constraint given as dC/dF. */
  const correct = (t: number, C: number, dF: Float64Array, scale: number, stiffness: number) => {
    const o = t * 9;
    let sum = 0;
    for (let d = 0; d < 3; d++) g[d] = 0;
    for (let c = 0; c < 3; c++) {
      for (let d = 0; d < 3; d++) {
        const v = scale * (dF[d] * inverse[o + c * 3] + dF[3 + d] * inverse[o + c * 3 + 1] + dF[6 + d] * inverse[o + c * 3 + 2]);
        g[3 + c * 3 + d] = v;
        g[d] -= v;
      }
    }
    for (let c = 0; c < 4; c++) sum += weight[ids[c]] * (g[c * 3] ** 2 + g[c * 3 + 1] ** 2 + g[c * 3 + 2] ** 2);
    if (sum === 0) return;
    const step = -C / (sum + 1 / (stiffness * volume[t] * dt * dt));
    for (let c = 0; c < 4; c++) {
      const p = ids[c], w = weight[p] * step;
      for (let d = 0; d < 3; d++) x[p * 3 + d] += w * g[c * 3 + d];
    }
  };
  const deform = (t: number) => {
    const o = t * 9, i = ids[0] * 3;
    for (let d = 0; d < 3; d++) {
      const a = x[ids[1] * 3 + d] - x[i + d], b = x[ids[2] * 3 + d] - x[i + d], c = x[ids[3] * 3 + d] - x[i + d];
      // F by columns: F[column * 3 + d].
      for (let col = 0; col < 3; col++) F[col * 3 + d] = a * inverse[o + col] + b * inverse[o + 3 + col] + c * inverse[o + 6 + col];
    }
  };

  const step = (seconds: number, gravity: number, closed: number, keep: number, lean = 0) => {
    const [down, forward] = [gravity * Math.cos(lean), gravity * Math.sin(lean)];
    dt = seconds;
    before.set(x);
    for (let p = 0; p < body.count; p++) {
      if (weight[p] === 0) continue;
      velocity[p * 3 + 1] -= down * dt;
      velocity[p * 3 + 2] += forward * dt;
      for (let d = 0; d < 3; d++) x[p * 3 + d] += velocity[p * 3 + d] * dt;
    }
    for (let t = 0; t < volume.length; t++) {
      if (volume[t] === 0) continue;
      for (let c = 0; c < 4; c++) ids[c] = body.tets[t * 4 + c];
      deform(t);
      let trace = 0;
      for (let k = 0; k < 9; k++) trace += F[k] * F[k];
      const r = Math.sqrt(trace);
      if (r > 1e-9) correct(t, r, F, 1 / r, material.shear);
      deform(t);
      // Cofactors: the gradient of det F, column by column.
      for (let col = 0; col < 3; col++) {
        const u = ((col + 1) % 3) * 3, v = ((col + 2) % 3) * 3;
        for (let d = 0; d < 3; d++) cof[col * 3 + d] = F[u + ((d + 1) % 3)] * F[v + ((d + 2) % 3)] - F[u + ((d + 2) % 3)] * F[v + ((d + 1) % 3)];
      }
      const J = F[0] * cof[0] + F[1] * cof[1] + F[2] * cof[2];
      correct(t, J - gamma, cof, 1, material.bulk);
    }
    for (let e = 0; e < lengths.length; e++) {
      const i = body.edges[e * 2], j = body.edges[e * 2 + 1];
      const sum = weight[i] + weight[j];
      if (sum === 0) continue;
      const dx = x[i * 3] - x[j * 3], dy = x[i * 3 + 1] - x[j * 3 + 1], dz = x[i * 3 + 2] - x[j * 3 + 2];
      const length = Math.hypot(dx, dy, dz);
      if (length < 1e-9) continue;
      const s = -(length - lengths[e]) / (sum + 1 / (material.skin * dt * dt)) / length;
      x[i * 3] += weight[i] * s * dx; x[i * 3 + 1] += weight[i] * s * dy; x[i * 3 + 2] += weight[i] * s * dz;
      x[j * 3] -= weight[j] * s * dx; x[j * 3 + 1] -= weight[j] * s * dy; x[j * 3 + 2] -= weight[j] * s * dz;
    }
    for (const cup of cups) hold(x, weight, cup, closed);
    for (let k = 0; k < x.length; k++) velocity[k] = ((x[k] - before[k]) / dt) * keep;
  };
  return { x, step };
}

/** Lets the body whose unloaded shape is `rest` come to rest. */
export function settle(body: SoftBody, rest: Float64Array, material: Material, options: Settle = {}): Float64Array {
  const { steps = 500, gravity = 9.81, cups = [], from = rest } = options;
  const { x, step } = stepper(body, rest, material, from, cups);
  for (let n = 0; n < steps; n++) step(1 / 600, gravity, Math.min(1, (n + 1) / (steps * 0.4)), 0.97);
  return x;
}

/** Brings what sticks out of the cup onto it, a little at a time while it closes. */
function hold(x: Float64Array, weight: Float64Array, cup: Cup, closed: number): void {
  const [cx, cy, cz] = cup.centre;
  const [nx, nz] = cup.out;
  const [a, b, c] = cup.radii;
  for (const p of cup.particles) {
    if (weight[p] === 0) continue;
    // Cups pushed together must not send one breast into the other.
    if (cup.wall && x[p * 3] * cup.wall < MIDLINE) x[p * 3] = cup.wall * MIDLINE;
    const dx = x[p * 3] - cx, y = x[p * 3 + 1] - cy, dz = x[p * 3 + 2] - cz;
    const along = dx * nx + dz * nz, across = dx * nz - dz * nx;
    if (along <= 0 || x[p * 3 + 1] > cup.neckline) continue;
    const r = Math.hypot(across / a, y / b, along / c);
    if (r <= 1) continue;
    const k = (1 / r - 1) * closed * 0.3;
    x[p * 3] += k * (along * nx + across * nz);
    x[p * 3 + 1] += k * y;
    x[p * 3 + 2] += k * (along * nz - across * nx);
  }
}

/**
 * The shape the breast would have with no gravity, roughly: what, under gravity,
 * comes close to today's shape again.
 */
export function unload(body: SoftBody, material: Material, rounds = 1, steps = 150): Float64Array {
  const rest = body.shape.slice();
  for (let n = 0; n < rounds; n++) {
    const got = settle(body, rest, material, { steps });
    for (let k = 0; k < rest.length; k++) if (body.free[(k / 3) | 0]) rest[k] += 0.8 * (body.shape[k] - got[k]);
  }
  return rest;
}

/** The body with a bra on: the same mesh with the breasts held, and the cups. */
export function wear(model: BodyModel, positions: Float32Array, flat: Float32Array, style: Style = STYLES[DEFAULT_STYLE]): { positions: Float32Array; cups: [Cup, Cup] } {
  const body = softBody(model, positions, flat);
  const volumes = sideVolumes(model, positions, flat);
  const cups = ([1, -1] as const).map((side) => fitCup(model, body, side, volumes[side > 0 ? 0 : 1] / 1e6, style)) as [Cup, Cup];
  // Nothing to solve on a chest with nothing to hold.
  if (cups.every((cup) => cup.particles.length === 0)) return { positions: positions.slice(), cups };
  const x = settle(body, unload(body, TISSUE), TISSUE, { from: body.shape, cups: cups.filter((cup) => cup.particles.length), steps: 200 });
  const worn = withSkin(body, positions, x);
  const shaped = style.ease ? eased(model, body, positions, worn, style.ease) : worn;
  return { positions: uncrossed(model, body, positions, shaped), cups };
}

/**
 * Evens out the movement from `before` to `after` over the breast, not the shape
 * itself. The mesh is fine and uneven around the nipple, and a cup that presses
 * hard leaves it standing proud.
 */
function eased(model: BodyModel, body: SoftBody, before: Float32Array, after: Float32Array, rounds: number): Float32Array {
  const moved = after.map((value, k) => value - before[k]);
  const weights = new Map([...body.skin].filter(([, p]) => body.free[p]).map(([v]) => [v, 0.5]));
  relax(model, moved, weights, rounds);
  // The mesh is folded and bunched at the nipple, and a cup that lifts it can open
  // that out into a point. So that patch only rides along with the skin around it.
  const patch = new Map<number, number>();
  for (const side of [1, -1] as const) {
    const [nx, ny, nz] = nippleOf(model, before, side);
    for (const v of weights.keys()) {
      if (Math.hypot(before[v * 3] - nx, before[v * 3 + 1] - ny, before[v * 3 + 2] - nz) < CARRIED) patch.set(v, 1);
    }
  }
  relax(model, moved, patch, 300);
  return before.map((value, k) => value + moved[k]);
}

/**
 * A large breast lifted or pressed by a cup can fold through itself. Where it does, the
 * cup's movement is evened out a little at a time until it no longer does, and
 * the breasts are kept to their own sides. A body that does not cross is returned
 * untouched.
 */
function uncrossed(model: BodyModel, body: SoftBody, before: Float32Array, after: Float32Array): Float32Array {
  const triangles = breastTriangles(model);
  let crossing = selfIntersections(after, triangles);
  if (!crossing) return after;
  const free = [...body.skin].filter(([, p]) => body.free[p]).map(([v]) => v);
  const weights = new Map(free.map((v) => [v, 0.5]));
  const moved = after.map((value, k) => value - before[k]);
  let best = after;
  for (let rounds = 0; rounds < MOST_UNCROSSING; rounds += 10) {
    relax(model, moved, weights, 10);
    const out = before.map((value, k) => value + moved[k]);
    for (const v of free) {
      const side = Math.sign(before[v * 3]);
      if (side && side * out[v * 3] < MIDLINE) out[v * 3] = side * MIDLINE;
    }
    const found = selfIntersections(out, triangles);
    if (found < crossing) [best, crossing] = [out, found];
    if (!found) break;
  }
  return best;
}

/** A style's cup for one side (1 is the wearer's left), in the body's own size. */
export function fitCup(model: BodyModel, body: SoftBody, side: 1 | -1, volume: number, style: Style): Cup {
  const mine = [...body.skin].filter(([v]) => Math.sign(body.shape[body.skin.get(v)! * 3]) === side);
  const at = (p: number, d: number) => body.shape[p * 3 + d];
  // The footprint on the chest where the breast has some depth.
  const root = mine.filter(([v, p]) => Math.hypot(...[0, 1, 2].map((d) => at(p, d) - at(body.chest.get(v)!, d))) > 0.012);
  // A nearly flat side has nothing to hold, but a bra still sits on it.
  if (root.length < 8) return flatCup(model, side);
  const chest = root.map(([v]) => body.chest.get(v)!);
  const xs = chest.map((p) => at(p, 0));
  const mid = (list: number[]) => (Math.min(...list) + Math.max(...list)) / 2;
  const half = (Math.max(...xs) - Math.min(...xs)) / 2;
  const nipple = body.skin.get(model.manifest.landmarks.nipple)!;
  const flatNipple = body.chest.get(model.manifest.landmarks.nipple)!;
  const cx = mid(xs);
  // Part of the way from where the nipple hangs to where it sits on a flat chest.
  const cy = at(nipple, 1) + style.lift * (at(flatNipple, 1) - at(nipple, 1));
  // The chest under the middle of the cup, and the way it faces.
  const near = chest.filter((p) => Math.abs(at(p, 1) - cy) < 0.035);
  const meanX = near.reduce((s, p) => s + at(p, 0), 0) / near.length;
  const meanZ = near.reduce((s, p) => s + at(p, 2), 0) / near.length;
  let slope = 0, spread = 0;
  for (const p of near) {
    slope += (at(p, 0) - meanX) * (at(p, 2) - meanZ);
    spread += (at(p, 0) - meanX) ** 2;
  }
  slope /= spread || 1;
  const long = Math.hypot(slope, 1);
  // Half an ellipsoid that holds the breast, with a little room for what lies behind
  // it. A large breast gets a wider cup, not an ever deeper one.
  const room = volume * style.room;
  const a = Math.max(half * style.wide, Math.cbrt(room / ((2 / 3) * Math.PI * style.tall * style.deepest)));
  const b = a * style.tall;
  const c = room / ((2 / 3) * Math.PI * a * b);
  return {
    centre: [cx - side * Math.min(MOST_PUSH, style.push * a), cy + style.raise * b, meanZ + slope * (cx - meanX)],
    out: [-slope / long, 1 / long],
    radii: [a, b, c],
    neckline: cy + style.raise * b + style.top * b,
    particles: mine.map(([, p]) => p),
    wall: style.apart ? side : 0,
  };
}

function flatCup(model: BodyModel, side: 1 | -1): Cup {
  const n = model.manifest.landmarks.nipple * 3;
  const { base } = model;
  return {
    centre: [side * Math.abs(base[n]), base[n + 1], base[n + 2] - 0.03],
    out: [0, 1],
    radii: [0.055, 0.05, 0.02],
    neckline: base[n + 1] + 0.02,
    particles: [],
    wall: 0,
  };
}

/** Writes the skin of a solved body into a copy of the mesh. */
export function withSkin(body: SoftBody, positions: Float32Array, x: Float64Array): Float32Array {
  const out = positions.slice();
  for (const [v, p] of body.skin) for (let d = 0; d < 3; d++) out[v * 3 + d] = x[p * 3 + d];
  return out;
}
