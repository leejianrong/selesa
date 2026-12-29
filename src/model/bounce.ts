/**
 * The breasts in motion, a jump on the spot (M2) or a walk (M3): worked out once,
 * a loop of frames, and then played back, since the solve is too slow to run live
 * (docs/bounce-spike.md). The motion is for the eye; nothing was measured.
 */
import { Quaternion, Vector3 } from "three";
import type { BodyModel } from "./body.ts";
import type { Drape, Point } from "./drape.ts";
import { BOB, bob, DOWN, GAITS } from "./gait.ts";
import { type Cup, softBody, stepper, TISSUE, unload } from "./softbody.ts";

export const FPS = 30;
const G = 9.81;
const JUMP = 24; // frames in one jump, which then repeats
const PERIOD = JUMP / FPS;
const FLIGHT = 0.32; // seconds in the air; the rest is landing and pushing off, knees bent
const SPEED = (G * FLIGHT) / 2; // at take-off
const PUSH = (2 * SPEED) / (PERIOD - FLIGHT); // upwards, on the ground
/** How high the jump goes, metres. */
export const PEAK = (SPEED * SPEED) / (2 * G);
/** The jolt as the feet land: m/s² at first, and the seconds in which it dies away. */
const IMPACT = 16;
const STRIKE = 0.05;
/** A garment that holds less than this (a string bikini) lets the breast move free in its fabric. */
const LOOSE = 0.2;
/** How far, in metres, the breast can press past the cup while moving: at least this, and more the less the garment holds. */
const GIVE = { least: 0.012, more: 0.03 };
/** The chest's lean is felt more than the tissue gives, which hangs little. */
const HANG = 2.5;
const SUBSTEPS = 20; // fewer are too soft
/**
 * Moving, the tissue is stiffer than at rest and loses speed to friction, or a
 * landing draws a large breast out long. In a bra, much more so: it is held.
 */
const MOVING = { bare: { stiffer: 2.5, damping: 12 }, bra: { stiffer: 4, damping: 13 } };
/** What a garment holds, from 0 (as bare) to 1 (a bra that holds the breast): see `hold` in styles.ts. */
const moving = (hold: number) => ({
  stiffer: MOVING.bare.stiffer + (MOVING.bra.stiffer - MOVING.bare.stiffer) * hold,
  damping: MOVING.bare.damping + (MOVING.bra.damping - MOVING.bare.damping) * hold,
});

/** The hips' drop at the bottom of a crouch, metres, and the chest's lean (degrees) there. */
export const DEEPEST = 0.19;
export const LEAN = 20;

/**
 * The chest's height, what is felt as gravity and how far the chest leans
 * forward (radians), at a time. Starts at take-off.
 */
export function jump(time: number) {
  const t = time % PERIOD;
  if (t < FLIGHT) return { height: SPEED * t - (G * t * t) / 2, gravity: 0, lean: 0 };
  const g = t - FLIGHT;
  const height = -SPEED * g + (PUSH * g * g) / 2;
  // The feet's strike sends a jolt up through the body, which dies away at once.
  return { height, gravity: G + PUSH + IMPACT * Math.exp(-g / STRIKE), lean: ((LEAN * Math.PI) / 180) * Math.min(1, Math.max(0, -height) / DEEPEST) };
}

/** The same for the walk, at a time: the chest rises and falls with each step. `frames` are those in two steps. */
export function walk(time: number, frames = GAITS.walk.frames) {
  const phase = (time * FPS) / frames;
  const rate = (4 * Math.PI * FPS) / frames;
  const gravity = G - BOB * rate * rate * Math.cos(4 * Math.PI * (phase - DOWN / 2));
  // The pose itself raises the chest, so there is no height to add.
  return { height: 0, gravity, lean: 0, rise: bob(phase) };
}

export const MOVES = {
  jump: { frames: JUMP, at: jump },
  walk: { frames: GAITS.walk.frames, at: walk },
  runway: { frames: GAITS.runway.frames, at: (time: number) => walk(time, GAITS.runway.frames) },
};
export type Move = keyof typeof MOVES;

export interface Motion {
  /** The mesh vertices that move against the body. */
  vertices: Uint32Array;
  /** For each frame, how far each of them is from where it rests: x y z, metres. */
  deltas: Float32Array;
  /** The whole body's height at each frame. */
  heights: Float32Array;
}

/** `positions` and `flat` are the body without a bra, `cups` the bra's if one is on and `hold` how firmly it holds. */
export function bounce(model: BodyModel, positions: Float32Array, flat: Float32Array, cups: Cup[] | null, move: Move = "jump", hold = 1): Motion {
  const { frames, at } = MOVES[move];
  const body = softBody(model, positions, flat);
  const held = (cups ?? []).filter((cup) => cup.particles.length && hold >= LOOSE).map((cup) => ({ ...cup, radii: [...cup.radii] as Cup["radii"] }));
  const { stiffer, damping } = moving(cups ? hold : 0);
  const tissue = { ...TISSUE, shear: TISSUE.shear * stiffer, skin: TISSUE.skin * stiffer };
  const vertices = [...body.skin].filter(([, p]) => body.free[p]);
  const deltas = new Float32Array(frames * vertices.length * 3);
  const heights = Float32Array.from({ length: frames }, (_, f) => at((f + 1) / FPS).height);
  const still = { vertices: Uint32Array.from(vertices, ([v]) => v), deltas, heights };
  if (!vertices.length) return still; // nothing on this chest to move
  const { x, step } = stepper(body, unload(body, tissue), tissue, body.shape, held);
  // At rest, then two loops to get into the swing of it, then the one that is kept.
  for (let n = 0; n < 600; n++) step(1 / 600, G, Math.min(1, n / 240), 0.97);
  const rest = x.slice();
  // A cup stretches and the breast presses into it, in the band and the straps too: the grip eases.
  const give = GIVE.least + GIVE.more * (1 - hold);
  for (const cup of held) cup.radii = cup.radii.map((r) => r + give) as Cup["radii"];
  const dt = 1 / FPS / SUBSTEPS;
  for (let f = 0; f < 3 * frames; f++) {
    for (let s = 0; s < SUBSTEPS; s++) {
      const now = at(f / FPS + s * dt);
      step(dt, now.gravity, 1, Math.exp(-damping * dt), now.lean * HANG);
    };
    if (f < 2 * frames) continue;
    vertices.forEach(([, p], i) => {
      for (let d = 0; d < 3; d++) deltas[((f - 2 * frames) * vertices.length + i) * 3 + d] = x[p * 3 + d] - rest[p * 3 + d];
    });
  }
  return still;
}

/** The body at rest (not yet posed) with a frame's movement added. */
export function moved(positions: Float32Array, { vertices, deltas }: Motion, frame: number): Float32Array {
  const out = positions.slice();
  const from = frame * vertices.length * 3;
  vertices.forEach((v, i) => {
    for (let d = 0; d < 3; d++) out[v * 3 + d] += deltas[from + i * 3 + d];
  });
  return out;
}

const CELL = 0.025;

/**
 * Lets a garment's own fabric and strings ride on the moving skin. `positions`
 * are the body at rest, `drape` the garment on it; `shown` is the same garment
 * as posed, `turn` the chest's turn in that pose, and `height` the jump's.
 */
export function rider(model: BodyModel, positions: Float32Array, motion: Motion, drape: Drape) {
  const slot = new Map(Array.from(motion.vertices, (v, i) => [v, i]));
  const cells = new Map<string, number[]>();
  const cell = (p: ArrayLike<number>, i: number, dx = 0, dy = 0, dz = 0) =>
    `${Math.floor(p[i] / CELL) + dx} ${Math.floor(p[i + 1] / CELL) + dy} ${Math.floor(p[i + 2] / CELL) + dz}`;
  for (const v of model.torsoVertices) {
    const at = cell(positions, v * 3);
    if (!cells.has(at)) cells.set(at, []);
    cells.get(at)!.push(v);
  }
  /** For each point, the skin it rides on and how much on each. */
  const bind = (points: ArrayLike<number>) =>
    Array.from({ length: points.length / 3 }, (_, n) => {
      const near: [number, number][] = [];
      for (let reach = 1; near.length < 4 && reach <= 4; reach *= 2) {
        near.length = 0;
        for (let dx = -reach; dx <= reach; dx++) for (let dy = -reach; dy <= reach; dy++) for (let dz = -reach; dz <= reach; dz++) {
          for (const v of cells.get(cell(points, n * 3, dx, dy, dz)) ?? []) {
            const d = [0, 1, 2].reduce((sum, k) => sum + (positions[v * 3 + k] - points[n * 3 + k]) ** 2, 0);
            if (near.length === 4 && d >= near[3][0]) continue;
            near.push([d, v]);
            near.sort((a, b) => a[0] - b[0]);
            near.length = Math.min(4, near.length);
          }
        }
      }
      const whole = near.reduce((sum, [d]) => sum + 1 / (d + 1e-5), 0);
      // Skin that does not move counts too: it holds the fabric where it is.
      return near.flatMap(([d, v]) => (slot.has(v) ? [[slot.get(v)!, 1 / (d + 1e-5) / whole]] : []));
    });
  const flatten = (points: Point[]) => points.flat();
  const fabric = bind(drape.positions);
  const cords = drape.cords.map((line) => bind(flatten(line)));
  const bows = bind(drape.bows.flatMap((bow) => bow.at));
  return (shown: Drape, frame: number, turn: Quaternion, height: number): Drape => {
    const from = frame * motion.vertices.length * 3;
    const step = new Vector3();
    const carry = (bound: number[][], point: ArrayLike<number>, i: number): Point => {
      step.set(0, 0, 0);
      for (const [s, w] of bound) {
        step.x += w * motion.deltas[from + s * 3];
        step.y += w * motion.deltas[from + s * 3 + 1];
        step.z += w * motion.deltas[from + s * 3 + 2];
      }
      step.applyQuaternion(turn);
      return [point[i] + step.x, point[i + 1] + step.y + height, point[i + 2] + step.z];
    };
    return {
      ...shown,
      positions: Float32Array.from(fabric.flatMap((bound, n) => carry(bound, shown.positions, n * 3))),
      place: shown.place ?? shown.positions,
      cords: shown.cords.map((line, c) => line.map((p, n) => carry(cords[c][n], p, 0))),
      bows: shown.bows.map((bow, n) => ({ ...bow, at: carry(bows[n], bow.at, 0) })),
    };
  };
}
