/** Finds the shape whose measured girths match the requested ones (ADR-0004). */
import { type BodyModel, defaultShape, type Shape } from "./body.ts";
import { type Girths, measure } from "./measure.ts";

/** Within the source data each control runs -1..1; wider limits extrapolate. */
export interface Range { min: number; max: number }
export interface Limits { ribs: Range; cup: Range }
export const NATIVE: Limits = { ribs: { min: -1, max: 1 }, cup: { min: -1, max: 1 } };
export const EXTENDED: Limits = { ribs: { min: -2, max: 3 }, cup: { min: -3, max: 2 } };

const TOLERANCE_CM = 2;

/** One control for ribcage size, one for breast size. */
export function shapeFor(ribs: number, cup: number, base: Shape = defaultShape()): Shape {
  // Past the source data's ribcage range, widen and deepen the whole torso as well.
  const beyond = Math.sign(ribs) * Math.max(0, Math.abs(ribs) - 1);
  return {
    ...base,
    weight: 0.5 + 0.5 * ribs,
    cupsize: 0.5 + 0.5 * cup,
    locals: {
      ...base.locals,
      "measure-underbust-circ": ribs,
      "measure-bust-circ": cup,
      "torso-scale-horiz": beyond,
      "torso-scale-depth": beyond,
    },
  };
}

export interface Solution { shape: Shape; girths: Girths; reached: boolean; positions: Float32Array }

export function solve(model: BodyModel, want: Girths, limits: Limits = EXTENDED, base: Shape = defaultShape()): Solution {
  const positions = new Float32Array(model.base.length);
  const at = (ribs: number, cup: number) => measure(model, model.blend(shapeFor(ribs, cup, base), positions));
  // Girth rises with its control, so search each in turn until they settle.
  const search = (target: number, range: Range, start: number, girth: (x: number) => number) => {
    // Secant steps from the current value, kept inside the limits.
    const clamp = (x: number) => Math.min(range.max, Math.max(range.min, x));
    let x0 = start;
    let f0 = girth(x0) - target;
    let x1 = clamp(x0 + (f0 < 0 ? 0.25 : -0.25));
    for (let i = 0; i < 6 && x1 !== x0; i++) {
      const f1 = girth(x1) - target;
      if (Math.abs(f1) < 0.1) return x1;
      const next = f1 === f0 ? x1 : clamp(x1 - (f1 * (x1 - x0)) / (f1 - f0));
      [x0, f0, x1] = [x1, f1, next];
    }
    return x1;
  };
  let ribs = 0;
  let cup = 0;
  let girths = at(ribs, cup);
  const off = () => Math.max(Math.abs(girths.underbust - want.underbust), Math.abs(girths.bust - want.bust));
  for (let round = 0; round < 5 && off() > 0.25; round++) {
    ribs = search(want.underbust, limits.ribs, ribs, (x) => at(x, cup).underbust);
    cup = search(want.bust, limits.cup, cup, (x) => at(ribs, x).bust);
    girths = at(ribs, cup);
  }
  return { shape: shapeFor(ribs, cup, base), girths, reached: off() <= TOLERANCE_CM, positions };
}
