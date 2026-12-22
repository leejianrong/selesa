/** Finds the shape whose measured girths match the requested ones (ADR-0004). */
import { type BodyModel, defaultShape, type Shape } from "./body.ts";
import { type Girths, measureBust, measureUnderbust } from "./measure.ts";

/** The source data's ribcage controls run -1..1; wider limits extrapolate. */
export interface Range { min: number; max: number }
export interface Limits { ribs: Range; cup: Range }
const CUP: Range = { min: -0.3, max: 1.8 };
export const NATIVE: Limits = { ribs: { min: -1, max: 1 }, cup: CUP };
export const EXTENDED: Limits = { ribs: { min: -2, max: 3 }, cup: CUP };

const TOLERANCE_CM = 2;

/** One control for ribcage size, one for breast size. */
export function shapeFor(ribs: number, cup: number, base: Shape = defaultShape()): Shape {
  // Past the source data's ribcage range, widen and deepen the whole torso as well.
  const beyond = Math.sign(ribs) * Math.max(0, Math.abs(ribs) - 1);
  return {
    ...base,
    weight: 0.5 + 0.5 * ribs,
    cupsize: 0,
    breast: cup,
    locals: { ...base.locals, "measure-underbust-circ": ribs, "torso-scale-horiz": beyond, "torso-scale-depth": beyond },
  };
}

export interface Solution { shape: Shape; girths: Girths; reached: boolean; positions: Float32Array }

/** Secant search for the control value whose girth hits the target; girth rises with it. */
function search(target: number, range: Range, girth: (x: number) => number): { x: number; got: number } {
  const clamp = (x: number) => Math.min(range.max, Math.max(range.min, x));
  let x0 = clamp(0);
  let f0 = girth(x0) - target;
  let x = clamp(x0 + (f0 < 0 ? 0.25 : -0.25));
  let f = girth(x) - target;
  for (let i = 0; i < 10 && Math.abs(f) >= 0.1; i++) {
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
  const ribs = search(want.underbust, limits.ribs, (x) =>
    measureUnderbust(model, model.blend(shapeFor(x, 0, base), positions)));
  const cup = search(want.bust, limits.cup, (x) =>
    measureBust(model, model.blend(shapeFor(ribs.x, x, base), positions)));
  const shape = shapeFor(ribs.x, cup.x, base);
  model.blend(shape, positions);
  const girths = { underbust: ribs.got, bust: measureBust(model, positions) };
  const off = Math.max(Math.abs(girths.underbust - want.underbust), Math.abs(girths.bust - want.bust));
  return { shape, girths, reached: off <= TOLERANCE_CM, positions };
}
