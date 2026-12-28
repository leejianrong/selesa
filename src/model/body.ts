/** Blends the exported MakeHuman offsets into one vertex buffer (port of Anny's weighting). */
import { type Frame, NEUTRAL_FRAME, slopeShoulders } from "./frame.ts";
import { type Form, cupShape, flattenChest, raiseBreasts, NEUTRAL_FORM } from "./breast.ts";

/** The narrow end of the shoulder-width control moves half as far as the wide end on the source data; this evens them. */
const NARROWER = 1.8;

export interface Target { name: string; factors: string[] | null; offset: number; count: number }
export interface Manifest {
  vertexCount: number;
  bodyVertexCount: number;
  triangleCount: number;
  deltaScale: number;
  landmarks: { nipple: number; underbust: number };
  targets: Target[];
  /** The skeleton (pose.ts): offsets into the data, as for the targets. */
  rig: { bones: string[]; parents: number[]; influences: number; skinIndex: number; skinWeight: number; joints: number; jointTargets: number };
  armVertices: { offset: number; count: number };
}

/** Raw model parameters, on Anny's scales: 0..1 with 0.5 average, locals -1..1. */
export interface Shape {
  age: number; // years, 25..90
  muscle: number;
  weight: number;
  height: number;
  proportions: number;
  cupsize: number; // the source data's cup; 0 is the flat chest sizes are built on
  breast: number | null; // our breast form (breast.ts); null leaves the source chest alone
  breastRight: number | null; // the wearer's right, when it differs; null matches `breast`
  rightCups: number; // cup steps the right breast is larger than the left
  firmness: number; // the source data's; the breast form has its own in `form`
  form: Form;
  frame: Frame; // ribcage and shoulders (frame.ts)
  locals: Record<string, number>; // signed; positive uses `-incr`, negative `-decr`
}

export const AGE_MIN = 25; // ADR-0003: no younger shapes exist in the assets
export const AGE_MAX = 90;

/** ADR-0003: nipples are flattened unless the user asks for them. */
export const NEUTRAL_NIPPLES = { "nipple-point": -1, "nipple-size": -1 };

export function defaultShape(): Shape {
  return { age: AGE_MIN, muscle: 0.5, weight: 0.5, height: 0.5, proportions: 0.5, cupsize: 0.5, breast: null, breastRight: null, rightCups: 0, firmness: 0.5, form: { ...NEUTRAL_FORM }, frame: { ...NEUTRAL_FRAME }, locals: { ...NEUTRAL_NIPPLES } };
}

/** Piecewise-linear weights over evenly spaced anchors 0..1. */
function spread(value: number, names: string[]): [string, number][] {
  const last = names.length - 1;
  const x = Math.min(1, Math.max(0, value)) * last;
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
    ...spread(shape.cupsize, ["mincup", "averagecup", "maxcup"]),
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
  /** For each torso vertex, those it shares an edge with. */
  readonly neighbours: Map<number, number[]>;
  /** Triangles without the arms, for torso measurements. */
  readonly torso: Uint32Array;
  private readonly data: { index: Uint16Array; delta: Int16Array }[];
  /** `rig.influences` bones for each vertex, and their weights out of 65535. */
  readonly skinIndex: Uint8Array;
  readonly skinWeight: Uint16Array;
  private readonly baseJoints: Float32Array;
  private readonly jointDeltas: Int16Array;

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
    const rings = new Map<number, Set<number>>(this.torsoVertices.map((v) => [v, new Set()]));
    for (let f = 0; f < torso.length; f += 3) {
      for (let k = 0; k < 3; k++) {
        const [a, b] = [torso[f + k], torso[f + ((k + 1) % 3)]];
        rings.get(a)!.add(b);
        rings.get(b)!.add(a);
      }
    }
    this.neighbours = new Map([...rings].map(([v, ring]) => [v, [...ring]]));
    // Offsets are only 2-byte aligned, which is all Uint16/Int16 views need.
    this.data = manifest.targets.map((t) => ({
      index: new Uint16Array(bin, t.offset, t.count),
      delta: new Int16Array(bin, t.offset + t.count * 2, t.count * 3),
    }));
    const { rig } = manifest;
    const corners = manifest.vertexCount * rig.influences;
    this.skinIndex = new Uint8Array(bin, rig.skinIndex, corners);
    this.skinWeight = new Uint16Array(bin, rig.skinWeight, corners);
    this.baseJoints = new Float32Array(bin, rig.joints, rig.bones.length * 3);
    this.jointDeltas = new Int16Array(bin, rig.jointTargets, manifest.targets.length * rig.bones.length * 3);
  }

  /** What the source data's full cup adds to this body's flattened chest. */
  cup(shape: Shape, flat: Float32Array): Float32Array {
    return cupShape(this, this.blend({ ...shape, cupsize: 1, breast: null }), flat, shape.form.width);
  }

  /** Vertices that the largest breast form moves by more than `min` metres. */
  breastVertices(min = 0.002): Set<number> {
    const full = this.cup(defaultShape(), this.blend({ ...defaultShape(), breast: 0 }));
    const grown = this.base.slice();
    raiseBreasts(this, grown, full, 1.8, NEUTRAL_FORM);
    // Sag reaches lower than size does.
    const sagged = this.base.slice();
    raiseBreasts(this, sagged, full, 1.8, { ...NEUTRAL_FORM, sag: 1 });
    const moves = (p: Float32Array, v: number) => Math.hypot(...[0, 1, 2].map((k) => p[v * 3 + k] - this.base[v * 3 + k])) > min;
    return new Set(this.torsoVertices.filter((v) => moves(grown, v) || moves(sagged, v)));
  }

  /**
   * Vertex positions in metres, Y up, facing +Z. Given `joints`, also writes
   * where each bone of the skeleton starts on this body.
   */
  blend(shape: Shape, out = new Float32Array(this.base.length), joints?: Float32Array): Float32Array {
    out.set(this.base);
    joints?.set(this.baseJoints);
    const factors = factorWeights(shape);
    const locals = { ...shape.locals, "measure-shoulder-dist": shape.frame.shoulders * (shape.frame.shoulders < 0 ? NARROWER : 1) };
    this.manifest.targets.forEach((target, n) => {
      const weight = targetWeight(target, factors, locals) * this.manifest.deltaScale;
      if (weight === 0) return;
      const { index, delta } = this.data[n];
      for (let i = 0; i < index.length; i++) {
        const v = index[i] * 3;
        out[v] += delta[i * 3] * weight;
        out[v + 1] += delta[i * 3 + 1] * weight;
        out[v + 2] += delta[i * 3 + 2] * weight;
      }
      if (!joints) return;
      const row = n * joints.length;
      for (let k = 0; k < joints.length; k++) joints[k] += this.jointDeltas[row + k] * weight;
    });
    if (shape.breast !== null) {
      flattenChest(this, out);
      const right = shape.breastRight ?? shape.breast;
      if (shape.breast !== 0 || right !== 0) raiseBreasts(this, out, this.cup(shape, out), shape.breast, shape.form, right);
    }
    if (shape.frame.slope !== 0) slopeShoulders(this, out, shape.frame.slope, joints);
    return out;
  }
}
