/** Blends the exported MakeHuman offsets into one vertex buffer (port of Anny's weighting). */
import { enlarge } from "./enlarge.ts";

export interface Target { name: string; factors: string[] | null; offset: number; count: number }
export interface Manifest {
  vertexCount: number;
  bodyVertexCount: number;
  triangleCount: number;
  deltaScale: number;
  landmarks: { nipple: number; underbust: number };
  targets: Target[];
  armVertices: { offset: number; count: number };
}

/** Raw model parameters, on Anny's scales: 0..1 with 0.5 average, locals -1..1. */
export interface Shape {
  age: number; // years, 25..90
  muscle: number;
  weight: number;
  height: number;
  proportions: number;
  cupsize: number; // beyond 0..1 goes past the source data
  firmness: number;
  locals: Record<string, number>; // signed; positive uses `-incr`, negative `-decr`
}

export const AGE_MIN = 25; // ADR-0003: no younger shapes exist in the assets
export const AGE_MAX = 90;

/** ADR-0003: nipples are flattened unless the user asks for them. */
export const NEUTRAL_NIPPLES = { "nipple-point": -1, "nipple-size": -1 };

export function defaultShape(): Shape {
  return { age: AGE_MIN, muscle: 0.5, weight: 0.5, height: 0.5, proportions: 0.5, cupsize: 0.5, firmness: 0.5, locals: { ...NEUTRAL_NIPPLES } };
}

/** Piecewise-linear weights over evenly spaced anchors 0..1. */
function spread(value: number, names: string[], extrapolate = false): [string, number][] {
  const last = names.length - 1;
  const x = (extrapolate ? value : Math.min(1, Math.max(0, value))) * last;
  const i = Math.min(last - 1, Math.max(0, Math.floor(x)));
  const t = x - i;
  return [[names[i], 1 - t], [names[i + 1], t]];
}

export function factorWeights(shape: Shape): Map<string, number> {
  const old = Math.min(1, Math.max(0, (shape.age - AGE_MIN) / (AGE_MAX - AGE_MIN)));
  return new Map<string, number>([
    ["female", 1],
    ["african", 1 / 3], ["asian", 1 / 3], ["caucasian", 1 / 3],
    ["young", 1 - old], ["old", old],
    ...spread(shape.muscle, ["minmuscle", "averagemuscle", "maxmuscle"]),
    ...spread(shape.weight, ["minweight", "averageweight", "maxweight"]),
    ...spread(shape.height, ["minheight", "maxheight"]),
    ...spread(shape.proportions, ["idealproportions", "uncommonproportions"]),
    // Below 0 extrapolates; above 1 is left to enlarge().
    ...spread(Math.min(1, shape.cupsize), ["mincup", "averagecup", "maxcup"], true),
    ...spread(shape.firmness, ["minfirmness", "averagefirmness", "maxfirmness"]),
  ]);
}

export function targetWeight(target: Target, factors: Map<string, number>, locals: Record<string, number>): number {
  if (target.factors) return target.factors.reduce((w, f) => w * (factors.get(f) ?? 0), 1);
  const match = /^(.*)-(incr|decr)$/.exec(target.name);
  if (!match) return 0;
  const value = locals[match[1]] ?? 0;
  return Math.max(0, match[2] === "incr" ? value : -value);
}

export class BodyModel {
  readonly manifest: Manifest;
  readonly base: Float32Array;
  readonly triangles: Uint32Array;
  readonly torsoVertices: number[];
  /** Triangles without the arms, for torso measurements. */
  readonly torso: Uint32Array;
  private readonly data: { index: Uint16Array; delta: Int16Array }[];

  constructor(manifest: Manifest, bin: ArrayBuffer) {
    this.manifest = manifest;
    const floats = manifest.vertexCount * 3;
    this.base = new Float32Array(bin, 0, floats);
    this.triangles = new Uint32Array(bin, floats * 4, manifest.triangleCount * 3);
    const arms = new Set(new Uint16Array(bin, manifest.armVertices.offset, manifest.armVertices.count));
    const torso: number[] = [];
    for (let f = 0; f < this.triangles.length; f += 3) {
      const face = this.triangles.subarray(f, f + 3);
      // The eyes come after the body vertices and are not part of the torso either.
      if (face.every((v) => !arms.has(v) && v < manifest.bodyVertexCount)) torso.push(...face);
    }
    this.torso = Uint32Array.from(torso);
    this.torsoVertices = [...new Set(torso)];
    // Offsets are only 2-byte aligned, which is all Uint16/Int16 views need.
    this.data = manifest.targets.map((t) => ({
      index: new Uint16Array(bin, t.offset, t.count),
      delta: new Int16Array(bin, t.offset + t.count * 2, t.count * 3),
    }));
  }

  /** Vertices that any cup-size target moves by more than `min` metres. */
  breastVertices(min = 0.002): Set<number> {
    const moved = new Set<number>();
    this.manifest.targets.forEach((target, n) => {
      if (target.factors?.length !== 6) return; // only the breast targets have six factors
      const { index, delta } = this.data[n];
      for (let i = 0; i < index.length; i++) {
        const length = Math.hypot(delta[i * 3], delta[i * 3 + 1], delta[i * 3 + 2]) * this.manifest.deltaScale;
        if (length > min) moved.add(index[i]);
      }
    });
    return moved;
  }

  /** Vertex positions in metres, Y up, facing +Z. */
  blend(shape: Shape, out = new Float32Array(this.base.length)): Float32Array {
    out.set(this.base);
    const factors = factorWeights(shape);
    this.manifest.targets.forEach((target, n) => {
      const weight = targetWeight(target, factors, shape.locals) * this.manifest.deltaScale;
      if (weight === 0) return;
      const { index, delta } = this.data[n];
      for (let i = 0; i < index.length; i++) {
        const v = index[i] * 3;
        out[v] += delta[i * 3] * weight;
        out[v + 1] += delta[i * 3 + 1] * weight;
        out[v + 2] += delta[i * 3 + 2] * weight;
      }
    });
    if (shape.cupsize > 1) enlarge(this, out, shape.cupsize - 1);
    return out;
  }
}
