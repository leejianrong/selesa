/**
 * Still poses, for display only: sizes and measurements are those of the rest
 * pose, which is the mesh as solved. A pose turns the bones of the MakeHuman
 * skeleton and the skin follows by its weights. Hands and feet are placed at
 * points found on the body itself, so that one pose fits every size.
 */
import { Matrix4, Quaternion, Vector3 } from "three";
import type { BodyModel } from "./body.ts";
import { crotchVertex } from "./clothing.ts";
import { type Drape, type Point, underFabric } from "./drape.ts";
import { DEEPEST, LEAN } from "./bounce.ts";
import { bob, foot, type Gait, GAITS } from "./gait.ts";

export const POSES = {
  standing: "Standing",
  relaxed: "Arms down",
  hips: "Hands on hips",
  sway: "Weight on one leg",
  turned: "Turned",
};
export type PoseName = keyof typeof POSES;
export const POSE_NAMES = Object.keys(POSES) as PoseName[];
export const DEFAULT_POSE: PoseName = "standing";

/** Each vertex's bones and weights, as used here. */
interface Skin {
  index: Uint8Array;
  weight: Float32Array;
  /** How much of each vertex goes with the arms. */
  arm: Float32Array;
}

const ARM = /^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/;
const TRUNK = /^(Root|pelvis|spine_0[12])$/;
const skins = new WeakMap<BodyModel, Skin>();
/** How much of a hand's twist the forearm takes. */
const FOREARM = 0.3;
/** How far each joint of a resting finger bends, radians. */
const CURL = 0.17;

/**
 * The source's weights, with two changes. The ribcage moves as one piece, as a
 * ribcage does: bending happens at the waist, and what is worn on the chest keeps
 * its fit. And the breast goes with the chest: an arm lowered to the side would
 * otherwise drag the side of a breast down with it.
 */
export function skinOf(model: BodyModel): Skin {
  let found = skins.get(model);
  if (found) return found;
  const { bones, influences } = model.manifest.rig;
  const index = model.skinIndex.slice();
  const weight = Float32Array.from(model.skinWeight, (w) => w / 65535);
  const chest = bones.indexOf("spine_03");
  const held = new Float32Array(model.manifest.vertexCount);
  let ring = [...model.breastVertices()];
  // All of the breast, fading out over the few rings of skin round it.
  for (const share of [1, 0.75, 0.5, 0.25]) {
    for (const v of ring) held[v] = share;
    ring = [...new Set(ring.flatMap((v) => model.neighbours.get(v)!))].filter((v) => !held[v]);
  }
  const under = model.base[model.manifest.landmarks.underbust * 3 + 1];
  const ease = (from: number, to: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const arm = new Float32Array(model.manifest.vertexCount);
  for (let v = 0; v < arm.length; v++) {
    const at = v * influences;
    // All of the ribcage above the line under the breasts, fading out to the waist.
    const height = model.base[v * 3 + 1];
    const ribs = Math.max(held[v], ease(under - 0.09, under - 0.01, height));
    /** Moves a share of some bones' hold on this vertex to another bone. */
    const give = (to: number, share: (bone: string) => number) => {
      let moved = 0, spare = -1, home = -1;
      for (let k = at; k < at + influences; k++) {
        if (index[k] === to && weight[k] > 0) {
          home = k;
          continue;
        }
        const part = weight[k] * share(bones[index[k]]);
        weight[k] -= part;
        moved += part;
        if (weight[k] === 0) spare = k;
      }
      if (moved <= 0) return;
      if (home < 0 && spare >= 0) index[(home = spare)] = to;
      if (home >= 0) weight[home] += moved;
      else for (let k = at; k < at + influences; k++) weight[k] /= 1 - moved;
    };
    give(chest, (bone) => (ARM.test(bone) || bone.startsWith("clavicle_") ? held[v] : TRUNK.test(bone) ? ribs : 0));
    for (let k = at; k < at + influences; k++) if (ARM.test(bones[index[k]])) arm[v] += weight[k];
  }
  skins.set(model, (found = { index, weight, arm }));
  return found;
}

/** The bones as they are turned: where each sends a point of the rest body. */
class Skeleton {
  private readonly names: string[];
  private readonly parents: number[];
  private readonly rest: Vector3[];
  private readonly local: Quaternion[];
  private readonly shift: Vector3[];
  constructor(model: BodyModel, joints: Float32Array) {
    const { bones, parents } = model.manifest.rig;
    this.names = bones;
    this.parents = parents;
    this.rest = bones.map((_, j) => new Vector3().fromArray(joints, j * 3));
    this.local = bones.map(() => new Quaternion());
    this.shift = bones.map(() => new Vector3());
  }
  bone(name: string) {
    const j = this.names.indexOf(name);
    if (j < 0) throw new Error(`no bone ${name}`);
    return j;
  }
  at(name: string) {
    return this.rest[this.bone(name)].clone();
  }
  /** Turns a bone, and all that hang from it, about an axis of the body: x across, y up, z forwards. */
  turn(name: string, axis: "x" | "y" | "z", degrees: number) {
    const about = new Vector3(axis === "x" ? 1 : 0, axis === "y" ? 1 : 0, axis === "z" ? 1 : 0);
    this.local[this.bone(name)].multiply(new Quaternion().setFromAxisAngle(about, (degrees * Math.PI) / 180));
  }
  move(name: string, x: number, y: number, z: number) {
    this.shift[this.bone(name)].set(x, y, z);
  }
  /** Each bone's turn and the place of its joint, parents first. */
  world() {
    const turn: Quaternion[] = [], place: Vector3[] = [];
    this.parents.forEach((parent, j) => {
      const from = this.rest[j].clone().add(this.shift[j]);
      if (parent < 0) {
        turn.push(this.local[j].clone());
        place.push(from);
        return;
      }
      turn.push(turn[parent].clone().multiply(this.local[j]));
      place.push(from.sub(this.rest[parent]).applyQuaternion(turn[parent]).add(place[parent]));
    });
    return { turn, place };
  }
  /** Holds a bone square to the floor, as at rest. */
  level(name: string) {
    this.face(this.bone(name), new Quaternion());
  }
  /** Points a thumb one way, whatever the rest of the hand is doing. */
  thumb(side: "l" | "r", way: Vector3) {
    const root = this.bone(`thumb_01_${side}`);
    const hand = this.world().turn[this.bone(`hand_${side}`)];
    const own = this.at(`thumb_03_${side}`).sub(this.rest[root]).normalize().applyQuaternion(hand);
    for (const part of ["02", "03"]) this.local[this.bone(`thumb_${part}_${side}`)].identity();
    this.face(root, new Quaternion().setFromUnitVectors(own, way.clone().normalize()).multiply(hand));
  }
  /** Sets a bone's turn against the body, whatever its parents are doing. */
  private face(j: number, wanted: Quaternion) {
    const parent = this.parents[j];
    this.local[j].copy(this.world().turn[parent].clone().invert().multiply(wanted));
  }
  /**
   * Bends a two-part limb so that its end comes to `target` (or as near as it
   * reaches), the middle joint sticking out towards `pole`. `bent` is the way it
   * sticks out at rest. Returns the turn of the lower part.
   */
  reach(upper: string, lower: string, end: string, target: Vector3, pole: Vector3, bent: Vector3): Quaternion {
    const [a, b, c] = [upper, lower, end].map((name) => this.bone(name));
    const root = this.world().place[a];
    const first = this.rest[b].clone().sub(this.rest[a]);
    const second = this.rest[c].clone().sub(this.rest[b]);
    const [one, two] = [first.length(), second.length()];
    const way = target.clone().sub(root);
    const far = Math.min((one + two) * 0.999, Math.max(Math.abs(one - two) * 1.001, way.length()));
    way.normalize();
    const out = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const cos = (one * one + far * far - two * two) / (2 * one * far);
    const middle = root.clone().addScaledVector(way, one * cos).addScaledVector(out, one * Math.sqrt(Math.max(0, 1 - cos * cos)));
    const tip = root.clone().addScaledVector(way, far);
    const hinge = (along: Vector3, towards: Vector3) => new Vector3().crossVectors(along, towards).normalize();
    // The limb's own bend at rest says which way it hinges; a straight one does not.
    const own = hinge(second, first);
    const given = hinge(first, bent);
    const bend = new Vector3().crossVectors(first, second).length() / (one * two);
    const restHinge = bend > 0.15 ? (own.dot(given) < 0 ? own.negate() : own) : given;
    const upperHinge = hinge(middle.clone().sub(root), out);
    this.face(a, between(first, restHinge, middle.clone().sub(root), upperHinge));
    const turned = between(second, restHinge, tip.sub(middle), upperHinge);
    this.face(b, turned);
    return turned;
  }
  /**
   * Turns a hand so that the fingers point along `fingers` and the palm faces
   * `palm`, the forearm taking some of the twist so that the wrist does not pinch.
   */
  hand(side: "l" | "r", fingers: Vector3, palm: Vector3, grip = { together: 0.75, curl: CURL, thumb: 0.35 }) {
    const [lower, hand] = [this.bone(`lowerarm_${side}`), this.bone(`hand_${side}`)];
    const wrist = this.rest[hand];
    const along = this.at(`middle_01_${side}`).sub(wrist);
    const across = this.at(`index_01_${side}`).sub(wrist).cross(this.at(`pinky_01_${side}`).sub(wrist));
    if (side === "l") across.negate(); // out of the palm on both hands
    const wanted = between(along, across.normalize(), fingers, palm);
    const forearm = this.world().turn[lower];
    const axis = wrist.clone().sub(this.rest[lower]).applyQuaternion(forearm).normalize();
    // The part of the hand's turn against the forearm that is about the forearm.
    const rest = wanted.clone().multiply(forearm.clone().invert());
    const spin = 2 * Math.atan2(new Vector3(rest.x, rest.y, rest.z).dot(axis), rest.w);
    const half = Math.atan2(Math.sin(spin), Math.cos(spin)) * FOREARM;
    this.face(lower, new Quaternion().setFromAxisAngle(axis, half).multiply(forearm));
    this.face(hand, wanted);
    this.restFingers(side, across, grip);
  }
  /** Fingers together and a little curled: at rest they are spread wide. */
  private restFingers(side: "l" | "r", palm: Vector3, grip: { together: number; curl: number; thumb: number }) {
    const run = (finger: string) => this.at(`${finger}_02_${side}`).sub(this.at(`${finger}_01_${side}`)).normalize();
    const middle = run("middle");
    for (const finger of ["index", "middle", "ring", "pinky"]) {
      const own = run(finger);
      const together = new Quaternion().slerp(new Quaternion().setFromUnitVectors(own, middle), grip.together);
      // Turning about this axis brings the finger towards the palm.
      const axis = new Vector3().crossVectors(middle, palm).normalize();
      for (const part of ["01", "02", "03"]) {
        const curl = new Quaternion().setFromAxisAngle(axis, grip.curl);
        this.local[this.bone(`${finger}_${part}_${side}`)].copy(part === "01" ? curl.multiply(together) : curl);
      }
    }
    const thumb = this.local[this.bone(`thumb_01_${side}`)];
    thumb.slerp(new Quaternion().setFromUnitVectors(run("thumb"), middle), grip.thumb);
  }
}

/** The turn that takes one pair of directions (the second square to the first, or nearly) to another. */
function between(along: Vector3, across: Vector3, toAlong: Vector3, toAcross: Vector3) {
  const basis = (u: Vector3, v: Vector3) => {
    const x = u.clone().normalize();
    const y = v.clone().addScaledVector(x, -v.dot(x)).normalize();
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, new Vector3().crossVectors(x, y)));
  };
  return basis(toAlong, toAcross).multiply(basis(along, across).invert());
}

/** A pose on one body: what it does to each bone. */
export interface Posed {
  /** For each bone, the matrix (3 rows of 4) that carries a rest point to the pose. */
  matrices: Float64Array;
  /** The turn of the upper chest, for directions on the breasts. */
  chest: Quaternion;
}

function matrices(skeleton: Skeleton, joints: Float32Array): Float64Array {
  const { turn, place } = skeleton.world();
  const out = new Float64Array(turn.length * 12);
  const m = new Matrix4();
  turn.forEach((q, j) => {
    const at = place[j].clone().sub(new Vector3().fromArray(joints, j * 3).applyQuaternion(q));
    const e = m.compose(at, q, new Vector3(1, 1, 1)).elements; // column by column
    for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) out[j * 12 + row * 4 + col] = e[col * 4 + row];
  });
  return out;
}

/** Writes each point moved by its bones into `out`. */
function carry(points: ArrayLike<number>, index: Uint8Array, weight: Float32Array, influences: number, m: Float64Array, out: Float32Array) {
  for (let v = 0; v < out.length / 3; v++) {
    const x = points[v * 3], y = points[v * 3 + 1], z = points[v * 3 + 2];
    let px = 0, py = 0, pz = 0;
    for (let k = v * influences; k < (v + 1) * influences; k++) {
      const w = weight[k];
      if (w === 0) continue;
      const o = index[k] * 12;
      px += w * (m[o] * x + m[o + 1] * y + m[o + 2] * z + m[o + 3]);
      py += w * (m[o + 4] * x + m[o + 5] * y + m[o + 6] * z + m[o + 7]);
      pz += w * (m[o + 8] * x + m[o + 9] * y + m[o + 10] * z + m[o + 11]);
    }
    out[v * 3] = px;
    out[v * 3 + 1] = py;
    out[v * 3 + 2] = pz;
  }
  return out;
}

export function skinned(model: BodyModel, positions: Float32Array, posed: Posed): Float32Array {
  const { index, weight } = skinOf(model);
  return carry(positions, index, weight, model.manifest.rig.influences, posed.matrices, new Float32Array(positions.length));
}

const CELL = 0.02; // metres
const BAND = 0.02; // height of a slice of the body
const SLAB = 0.02; // and its depth
/** How far an arm may press into the body before it is held further out. */
const PRESS = 0.006;

/** How far the body reaches to each side, in slices by height and depth, arms aside. */
function silhouette(model: BodyModel, positions: Float32Array) {
  const { arm } = skinOf(model);
  const wide = new Map<string, number>();
  const key = (side: number, y: number, z: number) => `${side} ${Math.floor(y / BAND)} ${Math.floor(z / SLAB)}`;
  for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
    if (arm[v] > 0.2) continue;
    const x = positions[v * 3], at = key(Math.sign(x), positions[v * 3 + 1], positions[v * 3 + 2]);
    wide.set(at, Math.max(wide.get(at) ?? 0, Math.abs(x)));
  }
  return {
    /** The body's half width on a side at a height, over a range of depths. */
    half(side: number, y: number, from: number, to: number) {
      let most = 0;
      for (let z = from; z <= to; z += SLAB) most = Math.max(most, wide.get(key(side, y, z)) ?? 0);
      return most;
    },
    /** How deep into the body the deepest of these points lies, from the side. */
    pressed(side: number, at: Float32Array, points: number[]) {
      let deepest = 0;
      for (const v of points) {
        const x = at[v * 3] * side;
        deepest = Math.max(deepest, (wide.get(key(side, at[v * 3 + 1], at[v * 3 + 2])) ?? 0) - x);
      }
      return deepest;
    },
  };
}

/** The vertices of an arm from half way down the upper arm, which must stay clear. */
function lowerArm(model: BodyModel, positions: Float32Array, joints: Float32Array, side: "l" | "r") {
  const { bones, influences } = model.manifest.rig;
  const { index, weight } = skinOf(model);
  const [shoulder, elbow] = [`upperarm_${side}`, `lowerarm_${side}`].map((name) => new Vector3().fromArray(joints, bones.indexOf(name) * 3));
  const along = elbow.clone().sub(shoulder);
  const own = new RegExp(`^(upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)_(0\\d_)?${side}$`);
  const out: number[] = [];
  const p = new Vector3();
  for (let v = 0; v < model.manifest.bodyVertexCount; v++) {
    let share = 0, upper = 0;
    for (let k = v * influences; k < (v + 1) * influences; k++) {
      if (own.test(bones[index[k]])) share += weight[k];
      if (bones[index[k]] === `upperarm_${side}`) upper += weight[k];
    }
    if (share < 0.6) continue;
    if (upper > 0.5 && p.fromArray(positions, v * 3).sub(shoulder).dot(along) / along.lengthSq() < 0.65) continue;
    out.push(v);
  }
  return out;
}

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** How far round from the front, towards the side, the knuckles rest on a hip. */
const KNUCKLES = (58 * Math.PI) / 180;

/** The point of the skin furthest out in a direction, at a height, arms aside. */
function outermost(model: BodyModel, positions: Float32Array, way: Vector3, height: number) {
  const { arm } = skinOf(model);
  let far = -Infinity, found = 0;
  for (const v of model.torsoVertices) {
    if (arm[v] > 0.2 || Math.abs(positions[v * 3 + 1] - height) > BAND) continue;
    if (positions[v * 3] * way.x <= 0) continue;
    const d = positions[v * 3] * way.x + positions[v * 3 + 2] * way.z;
    if (d > far) [far, found] = [d, v];
  }
  return V(positions[found * 3], height, positions[found * 3 + 2]);
}

/** A moment of the jump: how far the hips are down (metres), and 0 to 1 how far the feet are tucked up. */
export interface Leap { crouch: number; air: number }

/**
 * The pose on a body, given its rest positions and joints (BodyModel.blend).
 * `posture` goes from upright (0, the body as made) to rounded shoulders (1).
 * With `step`, a phase of the walk (gait.ts), or `leap`, a moment of the jump
 * (bounce.ts), the pose named is set aside (except hands on hips, which a step keeps).
 * Standing upright is the rest pose itself, and returns null.
 */
export function pose(model: BodyModel, positions: Float32Array, joints: Float32Array, name: PoseName, posture = 0, step?: number, leap?: Leap, gait: Gait = "walk"): Posed | null {
  const g = GAITS[gait]; // how the walk is carried (the hips tip by g.roll degrees and shift g.shift metres over the standing leg)
  // A walk step or a jump sets the pose named aside, but for hands on hips: the legs mid-stride and the hands on the hips, as a model stops at the end of a runway.
  if (leap || (step !== undefined && name !== "hips")) name = "standing";
  if (name === "standing" && !posture && step === undefined && !leap) return null;
  const skeleton = new Skeleton(model, joints);
  const sides = [["l", 1], ["r", -1]] as const; // the wearer's left is +x

  // The trunk first: where the arms go depends on where it ends up.
  if (name === "sway") {
    // The weight on the left leg: that hip up and out over its foot, and the
    // shoulders tipped the other way, so that the neck stays above the foot.
    skeleton.move("pelvis", 0.035, -0.008, 0);
    skeleton.turn("pelvis", "z", 6);
    // Bent at the waist only: from the ribs up the chest stays in one piece,
    // so that what is worn on it keeps its fit.
    skeleton.turn("spine_01", "z", -10);
    skeleton.turn("neck_01", "z", 2);
    skeleton.turn("head", "z", 3);
  }
  if (name === "turned") {
    skeleton.turn("spine_01", "y", 11);
    skeleton.turn("spine_02", "y", 7);
    skeleton.turn("neck_01", "y", -9);
    skeleton.turn("head", "y", -9);
  }
  // How far forward the left leg is, -1 to 1.
  const swing = step === undefined ? 0 : Math.cos(2 * Math.PI * step);
  // How far the hips tip and shift over the standing leg: +1 over the left, -1 over the right.
  const roll = step === undefined ? 0 : Math.sin(2 * Math.PI * (step - 0.05));
  if (step !== undefined) {
    // The hips drop to let the legs part, rise over the standing one and lean
    // over it, and turn with the leading leg; the ribs turn a little back.
    skeleton.move("pelvis", g.shift * roll, -0.012 + bob(step), 0);
    skeleton.turn("pelvis", "z", g.roll * roll);
    skeleton.turn("pelvis", "y", -g.yaw * swing);
    // The ribs turn against the hips and stay steadier over them.
    skeleton.turn("spine_01", "z", -0.7 * g.roll * roll);
    skeleton.turn("spine_01", "y", g.ribs * swing);
    skeleton.turn("spine_02", "y", (g.ribs * 5 / 9) * swing);
    skeleton.turn("head", "y", -g.head * swing);
  }
  // Crouched, the hips sink back over bent knees and the trunk leans forward;
  // the head stays level, looking ahead.
  const bent = leap ? Math.min(1, leap.crouch / DEEPEST) : 0;
  if (leap) {
    skeleton.move("pelvis", 0, -leap.crouch, -0.07 * bent);
    skeleton.turn("pelvis", "x", 0.45 * LEAN * bent);
    skeleton.turn("spine_01", "x", 0.3 * LEAN * bent);
    skeleton.turn("spine_02", "x", 0.25 * LEAN * bent);
    skeleton.turn("neck_01", "x", -0.3 * LEAN * bent);
    skeleton.turn("head", "x", -0.2 * LEAN * bent);
  }
  if (posture) {
    // A slouch: the low back flattens, the ribs tip forward, the shoulders roll
    // in, and the head comes forward while the eyes stay about level.
    skeleton.turn("spine_01", "x", -3 * posture);
    skeleton.turn("spine_02", "x", 10 * posture);
    skeleton.turn("neck_01", "x", 10 * posture);
    skeleton.turn("head", "x", -13 * posture);
    for (const [side, way] of sides) skeleton.turn(`clavicle_${side}`, "y", -14 * way * posture);
  }
  // Feet stay on the floor where they were, but for the free foot of the sway.
  if (name === "sway") {
    for (const [side, way] of sides) {
      const ankle = skeleton.at(`foot_${side}`);
      // The standing foot comes in under the body; the free one stays out, and
      // forward, its knee bent.
      if (side === "l") ankle.x -= 0.095;
      else ankle.add(V(0, 0, 0.09));
      skeleton.reach(`thigh_${side}`, `calf_${side}`, `foot_${side}`, ankle, V(way * 0.08, 0, 1), V(0, 0, 1));
      // The foot level again, whatever the leg above it does.
      skeleton.level(`foot_${side}`);
    }
  }

  if (step !== undefined) {
    for (const [side, way] of sides) {
      const at = foot(side === "l" ? step : step + 0.5, g.stride);
      const ankle = skeleton.at(`foot_${side}`);
      // The feet fall nearer one line than they stand (on the runway, each just across it),
      // and the free foot swings a little wide to pass the other.
      ankle.x = ankle.x * g.cross + way * g.out * at.swing;
      ankle.add(V(0, at.y, at.z));
      skeleton.reach(`thigh_${side}`, `calf_${side}`, `foot_${side}`, ankle, V(way * 0.04, 0, 1), V(0, 0, 1));
      skeleton.level(`foot_${side}`);
      skeleton.turn(`foot_${side}`, "x", at.tip);
    }
  }

  if (leap) {
    for (const [side, way] of sides) {
      // On the ground the feet stay where they were, so that the knees bend as
      // the hips sink; in the air they tuck up, toes down.
      const ankle = skeleton.at(`foot_${side}`);
      ankle.add(V(0, 0.07 * leap.air, -0.04 * leap.air));
      skeleton.reach(`thigh_${side}`, `calf_${side}`, `foot_${side}`, ankle, V(way * 0.06, 0, 1), V(0, 0, 1));
      skeleton.level(`foot_${side}`);
      skeleton.turn(`foot_${side}`, "x", 28 * leap.air);
    }
  }

  const trunk = skinned(model, positions, { matrices: matrices(skeleton, joints), chest: new Quaternion() });
  const body = silhouette(model, trunk);
  const rest = silhouette(model, positions);
  const chest = skeleton.world().turn[skeleton.bone("spine_03")];

  // Standing, the arms keep hanging as they did, from shoulders that have moved.
  if (name === "standing" && step === undefined && !leap) for (const [side] of sides) skeleton.level(`upperarm_${side}`);
  for (const [side, way] of name === "standing" && step === undefined && !leap ? [] : sides) {
    const hip = skeleton.world().place[skeleton.bone(`thigh_${side}`)];
    const shoulder = skeleton.world().place[skeleton.bone(`upperarm_${side}`)];
    const points = lowerArm(model, positions, joints, side);
    // With the weight on one leg, the hand on that side rests on its hip.
    if (name === "hips" || (name === "sway" && side === "l")) {
      // As a figure drawing has it: the elbow out to the side, four fingers down
      // and forward over the front of the hip, the thumb behind.
      const height = hip.y + 0.085;
      const normal = V(way * Math.sin(KNUCKLES), 0, Math.cos(KNUCKLES));
      const forward = V(-way * Math.cos(KNUCKLES), 0, Math.sin(KNUCKLES));
      const fingers = forward.clone().add(V(0, -0.75, 0)).normalize();
      const palm = V(-normal.x, -0.45, -normal.z);
      const knuckles = outermost(model, trunk, normal, height);
      const length = skeleton.at(`middle_01_${side}`).distanceTo(skeleton.at(`hand_${side}`));
      for (let out = 0; ; out += 0.008) {
        const target = knuckles.clone().addScaledVector(normal, 0.018 + out).addScaledVector(fingers, -length);
        skeleton.reach(`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, target, V(way, 0, -0.25), V(0, 0, -1));
        skeleton.hand(side, fingers, palm, { together: 0.65, curl: 0.24, thumb: 0 });
        skeleton.thumb(side, V(-way * 0.55, 0, -0.85));
        const at = skinned(model, positions, { matrices: matrices(skeleton, joints), chest });
        if (body.pressed(way, at, points) <= 0.012 || out > 0.06) break;
      }
      continue;
    }
    if (leap) {
      // Back and down into the crouch, then forward and up with the take-off.
      const forward = leap.air - 0.9 * bent;
      const height = hip.y - 0.02 + 0.2 * Math.max(0, forward);
      const out = Math.max(rest.half(way, hip.y, hip.z - 0.06, hip.z + 0.06) + 0.065, Math.abs(shoulder.x) + 0.055) + 0.12 * leap.air;
      const target = V(way * out, height, hip.z + 0.03 + 0.16 * forward);
      skeleton.reach(`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, target, V(way * 0.35, 0, -1), V(0, 0, -1));
      skeleton.hand(side, V(way * 0.06, -1, 0.1 + 0.35 * forward), V(-way, 0, 0.05));
      continue;
    }
    if (step !== undefined) {
      // Swinging against the leg on the same side, at one distance out all the
      // way round, or the arm would waver.
      const forward = -way * swing;
      const height = hip.y - 0.02 + 0.06 * Math.max(0, forward);
      const out = Math.max(rest.half(way, hip.y, hip.z - 0.06, hip.z + 0.06) + 0.065, Math.abs(shoulder.x) + 0.055);
      const target = V(way * out, height, hip.z + 0.03 + 0.22 * forward);
      skeleton.reach(`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, target, V(way * 0.35, 0, -1), V(0, 0, -1));
      skeleton.hand(side, V(way * 0.06, -1, 0.1 + 0.35 * forward), V(-way, 0, 0.05));
      continue;
    }
    // Beside the widest the body gets where the hand hangs.
    const height = hip.y - 0.02;
    let wide = 0;
    for (let y = height - 0.12; y <= height + 0.1; y += BAND) {
      wide = Math.max(wide, body.half(way, y, hip.z - 0.06, hip.z + 0.06));
    }
    for (let out = 0; ; out += 0.012) {
      const target = V(way * Math.max(wide + 0.035, Math.abs(shoulder.x) + 0.03) + way * out, height, hip.z + 0.035);
      skeleton.reach(`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, target, V(way * 0.35, 0, -1), V(0, 0, -1));
      skeleton.hand(side, V(way * 0.06, -1, 0.1), V(-way, 0, 0.05));
      // Clear of the body, or as near as it was at rest.
      const at = skinned(model, positions, { matrices: matrices(skeleton, joints), chest });
      if (body.pressed(way, at, points) <= Math.max(PRESS, rest.pressed(way, positions, points)) || out > 0.15) break;
    }
  }
  return { matrices: matrices(skeleton, joints), chest };
}

/**
 * The strip between the legs, painted as fabric under any bottom, posed or not:
 * it faces down, where a bottom's fabric can stand clear of the skin. In the form
 * of clothing.ts: above zero is painted.
 */
export function gusset(model: BodyModel, positions: Float32Array): Float32Array {
  const crotch = positions[crotchVertex(model) * 3 + 1];
  const painted = new Float32Array(model.manifest.vertexCount).fill(-0.01);
  for (const v of model.torsoVertices) {
    const y = positions[v * 3 + 1];
    // Barely above zero, so that the paint ends at the last marked point.
    if (Math.abs(model.base[v * 3]) < 0.02 && y > crotch - 0.01 && y < crotch + 0.04) painted[v] = 0.001;
  }
  return painted;
}

const underlays = new WeakMap<Drape, Float32Array>();

/**
 * The gusset, and the rest of the skin that a bottom's fabric hides standing, to
 * be painted its colour while posed. Skin and fabric do not stretch quite alike
 * where the legs move, and what comes through then must look like fabric, never
 * like skin. `positions` are the rest pose's.
 */
export function underlay(model: BodyModel, positions: Float32Array, drape: Drape): Float32Array {
  let found = underlays.get(drape);
  if (found) return found;
  const hidden = underFabric(model, positions, drape);
  const crotch = positions[crotchVertex(model) * 3 + 1];
  const { arm } = skinOf(model);
  found = gusset(model, positions);
  for (const v of model.torsoVertices) {
    const y = positions[v * 3 + 1];
    if (arm[v] < 0.2 && y > crotch - 0.03 && y < crotch + 0.14 && hidden(v)) found[v] = 0.001;
  }
  underlays.set(drape, found);
  return found;
}

// Which skin each point of a garment sits on: the same in every pose.
const bindings = new WeakMap<Drape, Map<string, { bones: Uint8Array; shares: Float32Array }>>();

/**
 * Carries a garment's own fabric (drape.ts) with the skin under it: each of its
 * points moves as the nearest skin does.
 */
export function poseDrape(model: BodyModel, positions: Float32Array, posed: Posed, drape: Drape): Drape {
  const { arm, index, weight } = skinOf(model);
  const { influences } = model.manifest.rig;
  const cells = new Map<string, number[]>();
  const cell = (x: number, y: number, z: number) => `${x} ${y} ${z}`;
  for (const v of model.torsoVertices) {
    if (arm[v] > 0.5) continue;
    const at = cell(Math.floor(positions[v * 3] / CELL), Math.floor(positions[v * 3 + 1] / CELL), Math.floor(positions[v * 3 + 2] / CELL));
    if (!cells.has(at)) cells.set(at, []);
    cells.get(at)!.push(v);
  }
  /** The bones of a point: those of the skin round it, the nearest counting most. */
  const bound = bindings.get(drape) ?? new Map<string, { bones: Uint8Array; shares: Float32Array }>();
  bindings.set(drape, bound);
  const follow = (name: string, points: ArrayLike<number>): Float32Array => {
    const own = influences * 4;
    const out = new Float32Array(points.length);
    const known = bound.get(name);
    if (known) return carry(points, known.bones, known.shares, own, posed.matrices, out);
    const count = points.length / 3;
    const bones = new Uint8Array(count * own);
    const shares = new Float32Array(count * own);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [points[i * 3], points[i * 3 + 1], points[i * 3 + 2]];
      const near: [number, number][] = [];
      // Outwards until there is skin enough: a string may hang well clear of it.
      for (let reach = 1; near.length < 4 && reach <= 8; reach *= 2) {
        near.length = 0;
        const [cx, cy, cz] = [x, y, z].map((v) => Math.floor(v / CELL));
        for (let dx = -reach; dx <= reach; dx++) {
          for (let dy = -reach; dy <= reach; dy++) {
            for (let dz = -reach; dz <= reach; dz++) {
              for (const v of cells.get(cell(cx + dx, cy + dy, cz + dz)) ?? []) {
                const d = (positions[v * 3] - x) ** 2 + (positions[v * 3 + 1] - y) ** 2 + (positions[v * 3 + 2] - z) ** 2;
                if (near.length === 4 && d >= near[3][0]) continue;
                near.push([d, v]);
                near.sort((a, b) => a[0] - b[0]);
                near.length = Math.min(4, near.length);
              }
            }
          }
        }
      }
      const parts = near.map(([d]) => 1 / (d + 1e-6));
      const whole = parts.reduce((a, b) => a + b, 0);
      near.forEach(([, v], n) => {
        for (let k = 0; k < influences; k++) {
          bones[i * own + n * influences + k] = index[v * influences + k];
          shares[i * own + n * influences + k] = (weight[v * influences + k] * parts[n]) / whole;
        }
      });
    }
    bound.set(name, { bones, shares });
    return carry(points, bones, shares, own, posed.matrices, out);
  };
  const fabric = follow("fabric", drape.positions);
  // Fabric on the chest goes with the chest, and on the hips with the pelvis.
  const under = positions[model.manifest.landmarks.underbust * 3 + 1];
  const crotch = positions[crotchVertex(model) * 3 + 1];
  // Strings are part of it too, or they would kink where they leave the fabric.
  const strung = Float32Array.from(drape.cords.flat(2));
  const all = new Float32Array(drape.positions.length + strung.length);
  const taken = new Float32Array(all.length);
  all.set(drape.positions);
  all.set(strung, drape.positions.length);
  taken.set(fabric);
  taken.set(follow("strings", strung), drape.positions.length);
  const grid = grids.get(drape) ?? gridOf(all);
  grids.set(drape, grid);
  const upper = evening(model, posed, grid, all, taken, "spine_03", (_, y) => (y - under + 0.13) / 0.07);
  // Between the legs only: at the hips the fabric has to follow the thigh.
  const lower = evening(model, posed, grid, all, taken, "pelvis", (x, y) =>
    Math.min(1, Math.max(0, (0.07 - Math.abs(x)) / 0.04)) * Math.min(1, Math.max(0, (crotch + 0.08 - y) / 0.04)));
  const even = (rest: Float32Array, moved: Float32Array) => {
    upper(rest, moved);
    lower(rest, moved);
  };
  even(drape.positions, fabric);
  const line = (name: string, points: Point[]): Point[] => {
    const rest = Float32Array.from(points.flat());
    const moved = follow(name, rest);
    even(rest, moved);
    return points.map((_, i) => [moved[i * 3], moved[i * 3 + 1], moved[i * 3 + 2]]);
  };
  const bows = drape.bows.map(({ at, out }, n) => {
    const [to, beyond] = line(`bow ${n}`, [at, [at[0] + out[0] * 0.02, at[1] + out[1] * 0.02, at[2] + out[2] * 0.02]]);
    const way = beyond.map((v, k) => v - to[k]);
    const size = Math.hypot(...way) || 1;
    return { at: to, out: way.map((v) => v / size) as Point };
  });
  return {
    positions: fabric,
    place: drape.positions,
    indices: drape.indices,
    lace: drape.lace,
    cords: drape.cords.map((points, n) => line(`cord ${n}`, points)),
    bows,
  };
}

/** The grid the evening out is done on, and how many rounds of it. */
const GRID = 0.012;
const EVENING = 60;

// Grid points are numbered; 1024 to a side is some 12 metres.
const node = (x: number, y: number, z: number) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;

/** The eight grid points round a rest point, with the share of each. */
function round(p: Float32Array, i: number, visit: (n: number, share: number, c: number) => void) {
  const g = [0, 1, 2].map((k) => p[i + k] / GRID);
  const low = g.map(Math.floor);
  for (let c = 0; c < 8; c++) {
    const step = [c & 1, (c >> 1) & 1, c >> 2];
    const share = step.reduce((s, d, k) => s * (d ? g[k] - low[k] : 1 - g[k] + low[k]), 1);
    visit(node(low[0] + step[0], low[1] + step[1], low[2] + step[2]), share, c);
  }
}

/** Where a garment's points lie on the evening grid: the same in every pose. */
function gridOf(points: Float32Array) {
  const ids = new Map<number, number>();
  const nodes = new Int32Array((points.length / 3) * 8), shares = new Float64Array(nodes.length);
  const weights: number[] = [];
  for (let i = 0; i < points.length; i += 3) {
    round(points, i, (n, share, c) => {
      let id = ids.get(n);
      if (id === undefined) {
        ids.set(n, (id = weights.length));
        weights.push(0);
      }
      weights[id] += share;
      nodes[(i / 3) * 8 + c] = id;
      shares[(i / 3) * 8 + c] = share;
    });
  }
  // Each grid point's six neighbours, or -1 where there is none.
  const beside = new Int32Array(weights.length * 6);
  for (const [n, id] of ids) {
    [1, -1, 1024, -1024, 1024 * 1024, -1024 * 1024].forEach((d, b) => (beside[id * 6 + b] = ids.get(n + d) ?? -1));
  }
  return { ids, nodes, shares, weights, beside };
}
type Grid = ReturnType<typeof gridOf>;
const grids = new WeakMap<Drape, Grid>();

/**
 * Fabric hanging clear of the body takes its movement from skin that may lie on
 * either side of a bend or between the legs, which would crumple it. So what the
 * fabric does besides moving with one bone is evened out, as a function of where it was at rest, so
 * that pieces, seams and strings all agree. What moves with that bone is left
 * exactly where it was put. Returns the correction, for any points of the
 * garment, as much of it as `much` says (0 to 1) for where they were at rest.
 */
function evening(model: BodyModel, posed: Posed, grid: Grid, points: Float32Array, moved: Float32Array, bone: string, much: (x: number, y: number) => number) {
  const chest = model.manifest.rig.bones.indexOf(bone) * 12;
  const m = posed.matrices;
  /** Where a point would go if it went with the bone. */
  const rigid = (p: Float32Array, i: number, row: number) => {
    const o = chest + row * 4;
    return m[o] * p[i] + m[o + 1] * p[i + 1] + m[o + 2] * p[i + 2] + m[o + 3];
  };
  const { nodes, shares, weights, beside } = grid;
  const count = weights.length;
  let field = new Float64Array(count * 3);
  let next = new Float64Array(count * 3);
  for (let i = 0; i < points.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const rest = moved[i + k] - rigid(points, i, k);
      for (let c = (i / 3) * 8; c < (i / 3) * 8 + 8; c++) field[nodes[c] * 3 + k] += shares[c] * rest;
    }
  }
  for (let v = 0; v < field.length; v++) field[v] /= weights[(v / 3) | 0] || 1;
  for (let pass = 0; pass < EVENING; pass++) {
    for (let id = 0; id < count; id++) {
      for (let k = 0; k < 3; k++) {
        let sum = 0, near = 0;
        for (let b = id * 6; b < id * 6 + 6; b++) {
          if (beside[b] < 0) continue;
          sum += field[beside[b] * 3 + k];
          near++;
        }
        next[id * 3 + k] = near ? (field[id * 3 + k] + sum / near) / 2 : field[id * 3 + k];
      }
    }
    [field, next] = [next, field];
  }
  return (rest: Float32Array, at: Float32Array) => {
    for (let i = 0; i < rest.length; i += 3) {
      const w = Math.min(1, Math.max(0, much(rest[i], rest[i + 1])));
      if (w === 0) continue;
      const found = [0, 0, 0];
      let whole = 0;
      round(rest, i, (n, share) => {
        const id = grid.ids.get(n);
        if (id === undefined) return;
        whole += share;
        for (let k = 0; k < 3; k++) found[k] += share * field[id * 3 + k];
      });
      // A string may run where there is no fabric: it stays as the skin took it.
      if (whole < 0.01) continue;
      for (let k = 0; k < 3; k++) at[i + k] += w * (rigid(rest, i, k) + found[k] / whole - at[i + k]);
    }
  };
}
