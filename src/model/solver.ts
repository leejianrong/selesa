/**
 * Finds the shape for two measurements: the ribcage matches the underbust, and the
 * breast holds the volume that size should (ADR-0006). The bust is then measured.
 */
import { type BodyModel, defaultShape, type Shape } from "./body.ts";
import { type Girths, measureBust, measureUnderbust, ribcageShape, sideVolumes } from "./measure.ts";
import { raiseBreasts } from "./breast.ts";
import { CM_PER_INCH, volumeFor } from "./sizes.ts";

/** The source data's ribcage controls run -1..1; wider limits extrapolate. */
export interface Range { min: number; max: number }
export interface Limits { ribs: Range; cup: Range }
const CUP: Range = { min: -0.3, max: 3.5 };
export const NATIVE: Limits = { ribs: { min: -1, max: 1 }, cup: CUP };
export const EXTENDED: Limits = { ribs: { min: -2, max: 3 }, cup: CUP };

const TOLERANCE_CM = 2;

/** One control for ribcage size, one for breast size. */
export function shapeFor(ribs: number, cup: number, base: Shape = defaultShape(), bulk = ribs): Shape {
  // Past the source data's ribcage range, widen and deepen the whole torso as well.
  const beyond = Math.sign(ribs) * Math.max(0, Math.abs(ribs) - 1);
  return {
    ...base,
    // `base.weight` is the build asked for; the ribcage search adds to it.
    weight: base.weight + 0.5 * bulk,
    cupsize: 0,
    breast: cup,
    locals: {
      ...base.locals,
      "measure-underbust-circ": ribs,
      "torso-scale-horiz": beyond + base.frame.ribWidth,
      "torso-scale-depth": beyond + base.frame.ribDepth,
    },
  };
}

export interface Solution {
  shape: Shape;
  girths: Girths;
  volume: { got: number; target: number }; // ml, the left breast
  rightVolume: { got: number; target: number };
  reached: boolean;
  positions: Float32Array;
}

/** Secant search for the control value that hits the target; the measure rises with it. */
function search(target: number, range: Range, close: number, girth: (x: number) => number): { x: number; got: number } {
  const clamp = (x: number) => Math.min(range.max, Math.max(range.min, x));
  let x0 = clamp(0);
  let f0 = girth(x0) - target;
  let x = clamp(x0 + (f0 < 0 ? 0.25 : -0.25));
  let f = girth(x) - target;
  for (let i = 0; i < 10 && Math.abs(f) >= close; i++) {
    const next = clamp(f === f0 ? x : x - (f * (x - x0)) / (f - f0));
    if (next === x) break;
    [x0, f0, x] = [x, f, next];
    f = girth(x) - target;
  }
  return { x, got: f + target };
}

export function solve(model: BodyModel, want: Girths, limits: Limits = EXTENDED, base: Shape = defaultShape()): Solution {
  const positions = new Float32Array(model.base.length);
  // The underbust ignores cup size, so the ribcage can be settled first.
  const ribsFor = (from: Shape, bulk?: number) => search(want.underbust, limits.ribs, 0.1, (x) =>
    measureUnderbust(model, model.blend(shapeFor(x, 0, from, bulk ?? x), positions)));
  // A wider or deeper ribcage is a change of shape, not of build: the build is
  // the one this underbust has with a neutral ribcage, hips and waist with it.
  const { ribWidth, ribDepth } = base.frame;
  const bulk = ribWidth || ribDepth ? ribsFor({ ...base, frame: { ...base.frame, ribWidth: 0, ribDepth: 0 } }).x : undefined;
  const ribs = ribsFor(base, bulk);
  const fitted = (cup: number) => shapeFor(ribs.x, cup, base, bulk ?? ribs.x);
  const flat = model.blend(ribcageShape(fitted(0)));
  // The chest is already flat, so each try only has to raise the breasts. The two
  // sides do not affect each other, so each is solved for its own volume.
  const cup = model.cup(fitted(0), flat);
  const fit = (side: 0 | 1, target: number) => {
    const found = search(target, limits.cup, 2, (x) => {
      positions.set(flat);
      raiseBreasts(model, positions, cup, x, base.form);
      return sideVolumes(model, positions, flat)[side];
    });
    return { size: found.x, volume: { got: found.got, target } };
  };
  const left = fit(0, volumeFor(want));
  const differs = base.rightCups !== 0 || base.form.rightSag !== 0;
  const right = differs ? fit(1, volumeFor({ underbust: want.underbust, bust: want.bust + base.rightCups * CM_PER_INCH })) : left;
  const shape = { ...fitted(left.size), breastRight: right.size };
  model.blend(shape, positions);
  const girths = { underbust: ribs.got, bust: measureBust(model, positions) };
  const near = ({ got, target }: { got: number; target: number }) => Math.abs(got - target) <= Math.max(25, 0.05 * target);
  const reached = Math.abs(girths.underbust - want.underbust) <= TOLERANCE_CM && near(left.volume) && near(right.volume);
  return { shape, girths, volume: left.volume, rightVolume: right.volume, reached, positions };
}
