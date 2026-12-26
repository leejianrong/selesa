/**
 * Nipple detail, shown only on the unclothed body (ADR-0003). The breast itself
 * stays smooth: the nipple is a small round dome set on it and the areola a tint
 * round that, so the mesh and every measurement are as they were.
 */
import type { BodyModel, Shape } from "./body.ts";
import { sidesOf } from "./breast.ts";
import { mirrorOf } from "./checks.ts";

export type Vec = [number, number, number];

export interface Nipple {
  vertex: number; // where it sits
  tilt: Vec; // added to the skin's outward direction: down and outwards with sag
  areola: number; // radius, metres
}

/** The dome's size, metres. */
export const NIPPLE = { radius: 0.0062, height: 0.0048 };

/** Both nipples of a solved body, the wearer's left (+x) first. */
export function nipplesOf(model: BodyModel, shape: Shape): Nipple[] {
  const left = model.manifest.landmarks.nipple;
  const sides = sidesOf(shape.form, shape.breast ?? 0, shape.breastRight ?? shape.breast ?? 0);
  return [left, mirrorOf(model, left)].map((vertex, i) => {
    const { size, sag } = sides[i];
    const out = i === 0 ? 1 : -1;
    // A flat side has nothing to hang.
    const hang = sag * Math.min(1, size * 2);
    return { vertex, tilt: [out * 0.45 * hang, -0.9 * hang, 0], areola: 0.016 * Math.min(1.25, 0.85 + 0.2 * size) };
  });
}

/** Which way a nipple points, from the skin's outward direction there. */
export function aim(normal: Vec, tilt: Vec): Vec {
  const sum = normal.map((value, k) => value + tilt[k]);
  const length = Math.hypot(...sum);
  return sum.map((value) => value / length) as Vec;
}
