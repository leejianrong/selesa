/**
 * The breast: the source data's full cup, which is round and soft, scaled to the
 * size wanted and then reshaped. The nipple is smoothed away, to be added back as
 * its own detail.
 */
import type { BodyModel } from "./body.ts";
import { mirrorOf } from "./checks.ts";

const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Averages each listed vertex's values with its neighbours', `weight` of the way. */
export function relax(model: BodyModel, data: Float32Array, weights: Map<number, number>, rounds: number): void {
  const vertices = Int32Array.from(weights.keys());
  const weight = Float64Array.from(weights.values());
  const rings = [...weights.keys()].map((v) => Int32Array.from(model.neighbours.get(v)!, (n) => n * 3));
  const next = new Float64Array(vertices.length * 3);
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < vertices.length; i++) {
      const at = vertices[i] * 3;
      const ring = rings[i];
      let x = 0, y = 0, z = 0;
      for (let n = 0; n < ring.length; n++) {
        x += data[ring[n]];
        y += data[ring[n] + 1];
        z += data[ring[n] + 2];
      }
      next[i * 3] = data[at] + weight[i] * (x / ring.length - data[at]);
      next[i * 3 + 1] = data[at + 1] + weight[i] * (y / ring.length - data[at + 1]);
      next[i * 3 + 2] = data[at + 2] + weight[i] * (z / ring.length - data[at + 2]);
    }
    for (let i = 0; i < vertices.length; i++) data.set(next.subarray(i * 3, i * 3 + 3), vertices[i] * 3);
  }
}

/** Shape controls, 0 neutral. None of them changes the volume a size holds. */
export interface Form {
  firmness: number; // soft breasts sit lower
  spacing: number; // further apart
  position: number; // higher on the chest
  projection: number; // narrower and further forward
  fullness: number; // more at the top
  sag: number; // 0..SAG_MAX: the breast hangs over its fold and the top empties
  rightSag: number; // added to `sag` for the wearer's right breast only
  width: number; // the base against the chest: wider and shallower, or narrower
}
/** The most any breast hangs, asked for or from its own weight. */
export const SAG_MAX = 0.7;
export const NEUTRAL_FORM: Form = { firmness: 0, spacing: 0, position: 0, projection: 0, fullness: 0, sag: 0, rightSag: 0, width: 0 };

/** Where the nipples are, and the ribcage width relative to the base mesh. */
function frame(model: BodyModel, positions: Float32Array) {
  const nipple = model.manifest.landmarks.nipple * 3;
  const nippleX = Math.abs(positions[nipple]);
  return { nippleX, nippleY: positions[nipple + 1], chestZ: positions[nipple + 2], ribs: nippleX / Math.abs(model.base[nipple]) };
}

/** Presses out the small mound the source chest has around each nipple. */
export function flattenChest(model: BodyModel, positions: Float32Array): void {
  const { nippleX, nippleY, chestZ, ribs } = frame(model, positions);

  const mound = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (positions[i + 2] < chestZ - 0.08) continue;
    const distance = Math.hypot(Math.abs(positions[i]) - nippleX, positions[i + 1] - nippleY) / (0.055 * ribs);
    if (distance < 1) mound.set(v, 1 - smooth(0.6, 1, distance));
  }
  relax(model, positions, mound, 150);
}

/** Solves a small symmetric system by elimination; `rows` hold the matrix and its right-hand side. */
function solveSystem(rows: number[][]): number[] {
  const n = rows.length;
  for (let c = 0; c < n; c++) {
    for (let r = c + 1; r < n; r++) {
      const factor = rows[r][c] / rows[c][c];
      for (let k = c; k <= n; k++) rows[r][k] -= factor * rows[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) x[r] = (rows[r][n] - x.reduce((sum, value, k) => sum + rows[r][k] * value, 0)) / rows[r][r];
  return x;
}

/**
 * Replaces the nipple and areola with the dome around them, in place: a smooth
 * surface is fitted to the ring of skin just outside, and the centre laid on it.
 */
function cap(model: BodyModel, data: Float32Array, centre: number, reach: number): void {
  const c = [0, 1, 2].map((k) => data[centre * 3 + k]);
  const away = (v: number) => Math.hypot(data[v * 3] - c[0], data[v * 3 + 1] - c[1], data[v * 3 + 2] - c[2]) / reach;
  const inside = model.torsoVertices.filter((v) => away(v) < 1);
  const ring = model.torsoVertices.filter((v) => away(v) >= 1 && away(v) < 1.9);

  // The ring's own axes: `up` faces out of the breast, u and v lie across it.
  const middle = [0, 1, 2].map((k) => ring.reduce((sum, v) => sum + data[v * 3 + k], 0) / ring.length);
  const out = [0, 1, 2].map((k) => c[k] - middle[k]);
  const up = out.map((value) => value / Math.hypot(...out));
  const flat = Math.hypot(up[2], up[0]);
  const u = [up[2] / flat, 0, -up[0] / flat];
  const v = [up[1] * u[2] - up[2] * u[1], up[2] * u[0] - up[0] * u[2], up[0] * u[1] - up[1] * u[0]];
  const local = (vertex: number) => [u, v, up].map((axis) => axis.reduce((sum, value, k) => sum + value * (data[vertex * 3 + k] - c[k]), 0) / reach);
  const terms = (a: number, b: number) => [1, a, b, a * a, a * b, b * b];

  const rows = Array.from({ length: 6 }, () => new Array<number>(7).fill(0));
  for (const vertex of ring) {
    const [a, b, height] = local(vertex);
    const t = terms(a, b);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) rows[i][j] += t[i] * t[j];
      rows[i][6] += t[i] * height;
    }
  }
  const fit = solveSystem(rows);

  // Even the points out first: the tip is folded and bunched.
  relax(model, data, new Map(inside.map((vertex) => [vertex, 1])), 60);
  for (const vertex of inside) {
    const [a, b, height] = local(vertex);
    const lift = terms(a, b).reduce((sum, value, i) => sum + value * fit[i], 0) - height;
    for (let k = 0; k < 3; k++) data[vertex * 3 + k] += up[k] * lift * reach;
  }
}

/**
 * What the full cup adds to a flattened chest, per vertex, with the nipple
 * smoothed out. `full` is the source data's largest cup on the same body and is
 * overwritten.
 */
export function cupShape(model: BodyModel, full: Float32Array, flat: Float32Array, width = 0): Float32Array {
  const nipple = model.manifest.landmarks.nipple;
  const reach = 0.033 * frame(model, flat).ribs;
  // The landmark is on the wearer's left; the other side mirrors it.
  const mirrored = mirrorOf(model, nipple);
  for (const centre of [nipple, mirrored]) cap(model, full, centre, reach);
  const cup = new Float32Array(flat.length);
  for (const v of model.torsoVertices) for (let k = v * 3; k < v * 3 + 3; k++) cup[k] = full[k] - flat[k];
  if (width !== 0) reshapeBase(model, cup, flat, width);
  return cup;
}

/**
 * Changes how much chest the breast sits on; the solver then restores the volume.
 * The cup is redrawn over a larger or smaller patch around the nipple, so its
 * round shape is kept: each point takes what the cup had at the matching spot.
 */
function reshapeBase(model: BodyModel, cup: Float32Array, flat: Float32Array, width: number): void {
  const { nippleX, nippleY } = frame(model, flat);
  const stretch = 1 + 0.3 * width;
  const original = cup.slice();
  const redrawn = new Map<number, number>();
  // The front-facing triangles, to look spots up on by where they sit across the chest.
  const front: number[][] = [];
  for (let f = 0; f < model.torso.length; f += 3) {
    const [a, b, c] = [model.torso[f] * 3, model.torso[f + 1] * 3, model.torso[f + 2] * 3];
    const area = (flat[b] - flat[a]) * (flat[c + 1] - flat[a + 1]) - (flat[c] - flat[a]) * (flat[b + 1] - flat[a + 1]);
    if (area > 0 && flat[a + 2] > 0) front.push([a, b, c, area]);
  }
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (flat[i + 2] <= 0) continue;
    const side = Math.sign(flat[i]) * nippleX;
    const x = side + (flat[i] - side) / stretch;
    const y = nippleY + (flat[i + 1] - nippleY) / stretch;
    if (Math.hypot(flat[i] - side, flat[i + 1] - nippleY) > 0.2) continue;
    cup[i] = cup[i + 1] = cup[i + 2] = 0;
    redrawn.set(v, 0.5);
    for (const [a, b, c, area] of front) {
      const wb = ((x - flat[a]) * (flat[c + 1] - flat[a + 1]) - (flat[c] - flat[a]) * (y - flat[a + 1])) / area;
      const wc = ((flat[b] - flat[a]) * (y - flat[a + 1]) - (x - flat[a]) * (flat[b + 1] - flat[a + 1])) / area;
      if (wb < 0 || wc < 0 || wb + wc > 1) continue;
      for (let k = 0; k < 3; k++) cup[i + k] = original[a + k] * (1 - wb - wc) + original[b + k] * wb + original[c + k] * wc;
      break;
    }
  }
  // Looking spots up leaves small ripples; even them out.
  relax(model, cup, redrawn, 4);
}

/**
 * How far of the way to full sag a breast hangs by its own weight: the heavier it
 * is, the more, and firm tissue resists. A rule of thumb (docs/gravity-check.md).
 */
export const ownWeight = (size: number, firmness: number) => 0.3 * smooth(0.5, 1.8, size) * (1 - 0.6 * firmness);

/** Each side's size and the sag it has, asked for and from its own weight; left first. */
export function sidesOf(form: Form, left: number, right: number) {
  const side = (size: number, asked: number) => {
    const weight = ownWeight(size, form.firmness);
    const sag = Math.min(SAG_MAX, Math.max(0, asked));
    return { size, sag: sag + (SAG_MAX - sag) * weight };
  };
  return [side(left, form.sag), side(right, form.sag + form.rightSag)];
}

/**
 * Raises both breasts on a flattened chest, in place. A size of 1 is the source
 * data's full cup, 0 leaves that side flat, and larger sizes scale the same round
 * shape up. `right` is the wearer's right (negative x).
 */
export function raiseBreasts(model: BodyModel, positions: Float32Array, cup: Float32Array, left: number, form: Form, right = left): void {
  const { nippleY } = frame(model, positions);
  let peak = 0;
  for (const v of model.torsoVertices) peak = Math.max(peak, cup[v * 3 + 2]);
  if (peak === 0) return;

  const sides = sidesOf(form, left, right);

  const fold = new Map<number, number>();
  for (const v of model.torsoVertices) {
    const i = v * 3;
    if (cup[i] === 0 && cup[i + 1] === 0 && cup[i + 2] === 0) continue;
    const sign = Math.sign(positions[i]);
    const { size, sag } = sides[sign < 0 ? 1 : 0];
    if (size === 0) continue;
    // How much of the way from the rim to the front this point is.
    const out = Math.min(1, Math.max(0, cup[i + 2] / peak));
    const upper = smooth(-0.02, 0.05, positions[i + 1] - nippleY);
    const narrow = 1 - 0.06 * form.projection;
    // Very large breasts move apart a little so that they do not run into each other.
    const apart = 0.015 * form.spacing + 0.012 * Math.max(0, size - 1);
    // The turn into the fold is scaled up less than the dome, or it would run into
    // the chest on very large sizes.
    const low = 1 - smooth(-0.03, 0.01, positions[i + 1] - nippleY);
    const grow = size <= 1 ? size : 1 + (size - 1) * (1 - low * (1 - smooth(0, 0.6, out)));
    positions[i] += grow * cup[i] * narrow + sign * apart * out * Math.min(1, size * 2);
    positions[i + 1] += grow * cup[i + 1] * narrow + 0.025 * form.position * out
      // Sag carries the outer part down, so it hangs over the fold as a teardrop.
      - sag * peak * Math.min(1.6, size) * out;
    // The two breasts may press together but never pass through each other.
    const inner = 0.002;
    if (sign !== 0 && sign * positions[i] < inner) positions[i] = sign * inner * Math.exp((sign * positions[i] - inner) / inner);
    positions[i + 2] += grow * cup[i + 2] * (1 + 0.18 * form.projection + upper * (0.35 * form.fullness - 0.45 * sag));
    // Skin doubles back in the fold of a mid-sized breast; evening it out a little
    // stops the two layers crossing.
    const crease = low * (1 - smooth(0.2, 0.5, out)) * smooth(0.5, 0.7, size) * (1 - smooth(1, 1.3, size));
    if (crease > 0) fold.set(v, 0.3 * crease);
  }
  relax(model, positions, fold, 1);
}
