/**
 * Nipple detail, shown only on the unclothed body (ADR-0003). The breast itself
 * stays smooth: the nipple is a small round dome set on it and the areola a tint
 * round that, so the mesh and every measurement are as they were.
 */
import type { BodyModel, Shape } from "./body.ts";
import { sidesOf } from "./breast.ts";
import { mirrorOf } from "./checks.ts";

export type Vec = [number, number, number];

/** What the owner of the body can change, each -1..1. Never saved or put in a link. */
export interface Detail {
  areolaSize: number;
  areolaTone: number; // from faint to deep
  nippleSize: number; // across
  nippleProjection: number; // how far it stands out
}

export const NEUTRAL_DETAIL: Detail = { areolaSize: 0, areolaTone: 0, nippleSize: 0, nippleProjection: 0 };

export interface Nipple {
  vertex: number; // where it sits
  tilt: Vec; // added to the skin's outward direction: down and outwards with sag
  areola: number; // radius, metres
  radius: number; // of the dome
  height: number;
  tint: Vec; // what the skin's colour is multiplied by over the areola
}

/** The dome and tint with every control in the middle. Lengths in metres. */
const RADIUS = 0.0062;
const HEIGHT = 0.0048;
const TINT: Vec = [0.8, 0.56, 0.54];

/** A value with the control in the middle, and what it is times at either end. */
const scaled = (value: number, control: number, least: number, most: number) => value * (control < 0 ? 1 + (1 - least) * control : 1 + (most - 1) * control);

/**
 * The dome's outline from foot to tip, as [out, up] pairs to spin round. The
 * foot goes under the skin far enough that a wide one leaves no gap over a small
 * breast's curve.
 */
export function domeProfile(radius: number, height: number): [number, number][] {
  const sunk = Math.max(0.0017, (1.45 * radius) ** 2 / (2 * 0.035));
  return [[1.45 * radius, -sunk], ...[[1.15, 0], [0.98, 0.3], [0.88, 0.6], [0.66, 0.85], [0.36, 0.97], [0, 1]]
    .map(([r, h]): [number, number] => [r * radius, h * height])];
}

/** Both nipples of a solved body, the wearer's left (+x) first. */
export function nipplesOf(model: BodyModel, shape: Shape, detail: Detail = NEUTRAL_DETAIL): Nipple[] {
  const left = model.manifest.landmarks.nipple;
  const sides = sidesOf(shape.form, shape.breast ?? 0, shape.breastRight ?? shape.breast ?? 0);
  const radius = scaled(RADIUS, detail.nippleSize, 0.7, 1.4);
  // Never much taller than it is half wide, so that it stays round.
  const height = Math.min(1.1 * radius, scaled(HEIGHT, detail.nippleProjection, 0.35, 1.7));
  const deep = scaled(1, detail.areolaTone, 0.25, 2);
  const tint = TINT.map((channel) => channel ** deep) as Vec;
  return [left, mirrorOf(model, left)].map((vertex, i) => {
    const { size, sag } = sides[i];
    const out = i === 0 ? 1 : -1;
    // A flat side has nothing to hang.
    const hang = sag * Math.min(1, size * 2);
    // The areola always reaches past the nipple's foot.
    const areola = Math.max(1.45 * radius + 0.002, scaled(0.016 * Math.min(1.25, 0.85 + 0.2 * size), detail.areolaSize, 0.65, 1.6));
    return { vertex, tilt: [out * 0.45 * hang, -0.9 * hang, 0], areola, radius, height, tint };
  });
}

/** Which way a nipple points, from the skin's outward direction there. */
export function aim(normal: Vec, tilt: Vec): Vec {
  const sum = normal.map((value, k) => value + tilt[k]);
  const length = Math.hypot(...sum);
  return sum.map((value) => value / length) as Vec;
}
