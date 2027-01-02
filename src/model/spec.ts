/**
 * Everything that describes a body, and its form as a link fragment. Whether the
 * body is clothed is deliberately not part of it: that is asked in each browser
 * (ADR-0003).
 */
import { AGE_MAX, AGE_MIN } from "./body.ts";
import { SAG_MAX } from "./breast.ts";
import { DEFAULT_POSE, POSE_NAMES, type PoseName } from "./pose.ts";
import { DEFAULT_STYLE, STYLE_NAMES, type StyleName } from "./styles.ts";
import { BUST_CM, clampCm, sizeToCm, type System, UNDERBUST_CM } from "./sizes.ts";

/** Raise this when a link's values would no longer give the same body. */
export const VERSION = 1;

/** Every slider as [lowest, highest, default]. */
export const SLIDERS = {
  sag: [0, SAG_MAX, 0],
  firmness: [-1, 1, 0],
  spacing: [-1, 1, 0],
  position: [-1, 1, 0],
  projection: [-1, 1, 0],
  fullness: [-1, 1, 0],
  width: [-0.4, 1, 0], // narrower than this, many sizes cross themselves
  rightCups: [-2, 2, 0],
  rightSag: [-0.5, 0.5, 0],
  build: [0, 1, 0.5],
  height: [0, 1, 0.5],
  ribWidth: [-1, 1, 0],
  ribDepth: [-1, 1, 0],
  shoulders: [-1, 1, 0],
  slope: [-1, 1, 0],
  age: [AGE_MIN, AGE_MAX, AGE_MIN],
} satisfies Record<string, [number, number, number]>;
export type Slider = keyof typeof SLIDERS;
export const SLIDER_NAMES = Object.keys(SLIDERS) as Slider[];

export interface BodySpec {
  underbust: number; // cm
  bust: number; // cm
  system: System;
  unit: "cm" | "in";
  tone: number; // index of a skin tone
  bra: number | null; // index of a bra colour; null when none is worn
  braStyle: StyleName; // says nothing while no bra is worn
  trim: number | null; // index of a second colour for strings and edges; null matches
  autoBuild: boolean; // the build follows the size; `sliders.build` then says nothing
  pose: PoseName; // how the body stands; sizes are those of the rest pose
  posture: number; // 0 upright, 1 rounded shoulders; display only, as the pose is
  sliders: Record<Slider, number>;
}
export const TONE_COUNT = 10;
const DEFAULT_TONE = 3;
/** Links made with six tones (`tone`, 0 to 5) open the nearest of the ten (`skin`). */
const OLD_TONES = [0, 2, 3, 5, 6, 8];
export const BRA_COLOUR_COUNT = 14; // tests hold it equal to BRA_COLOURS

export function defaultSpec(): BodySpec {
  const sliders = Object.fromEntries(SLIDER_NAMES.map((name) => [name, SLIDERS[name][2]])) as Record<Slider, number>;
  return { ...sizeToCm(34, "C"), system: "UK", unit: "cm", tone: DEFAULT_TONE, bra: null, braStyle: DEFAULT_STYLE, trim: null, autoBuild: true, pose: DEFAULT_POSE, posture: 0, sliders };
}

/** The fragment for a link, without the `#`. Defaults are left out. */
export function encodeSpec(spec: BodySpec): string {
  const out = new URLSearchParams({ v: String(VERSION), underbust: String(spec.underbust), bust: String(spec.bust) });
  if (spec.system !== "UK") out.set("system", spec.system);
  if (spec.unit !== "cm") out.set("unit", spec.unit);
  if (spec.tone !== DEFAULT_TONE) out.set("skin", String(spec.tone));
  if (spec.bra !== null) out.set("bra", String(spec.bra));
  if (spec.bra !== null && spec.braStyle !== DEFAULT_STYLE) out.set("style", spec.braStyle);
  if (spec.bra !== null && spec.trim !== null) out.set("trim", String(spec.trim));
  if (spec.autoBuild) out.set("build", "auto");
  if (spec.pose !== DEFAULT_POSE) out.set("pose", spec.pose);
  if (spec.posture !== 0) out.set("posture", String(spec.posture));
  for (const name of SLIDER_NAMES) {
    if (name === "build" && spec.autoBuild) continue;
    if (spec.sliders[name] !== SLIDERS[name][2]) out.set(name, String(spec.sliders[name]));
  }
  return out.toString();
}

/**
 * Reads a fragment. "none" means it is not a body link, "unknown" that another
 * version made it. Anything missing or out of range falls back or is clamped.
 */
export function decodeSpec(fragment: string): BodySpec | "none" | "unknown" {
  const values = new URLSearchParams(fragment.replace(/^#/, ""));
  if (!values.has("v")) return "none";
  if (values.get("v") !== String(VERSION)) return "unknown";
  const number = (name: string, [min, max, fallback]: number[]) => {
    const text = values.get(name);
    const value = text === null || text === "" ? NaN : Number(text);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  };
  const spec = defaultSpec();
  spec.underbust = clampCm(number("underbust", [-Infinity, Infinity, spec.underbust]), UNDERBUST_CM).value;
  spec.bust = clampCm(number("bust", [-Infinity, Infinity, spec.bust]), BUST_CM).value;
  if (values.get("system") === "US") spec.system = "US";
  if (values.get("unit") === "in") spec.unit = "in";
  const old = Math.round(number("tone", [0, OLD_TONES.length - 1, -1]));
  spec.tone = Math.round(number("skin", [0, TONE_COUNT - 1, old >= 0 ? OLD_TONES[old] : DEFAULT_TONE]));
  // Anything that is not a colour means no bra.
  const bra = number("bra", [-1, BRA_COLOUR_COUNT - 1, -1]);
  if (bra >= 0) {
    spec.bra = Math.round(bra);
    // A link made before there were styles, or naming one we lack, gets the soft cup.
    spec.braStyle = STYLE_NAMES.find((name) => name === values.get("style")) ?? DEFAULT_STYLE;
    const trim = number("trim", [-1, BRA_COLOUR_COUNT - 1, -1]);
    spec.trim = trim >= 0 ? Math.round(trim) : null;
  }
  // A link from before builds followed the size leaves it out, and means average.
  spec.autoBuild = values.get("build") === "auto";
  // A link without one, or naming one we lack, stands as bodies always have.
  spec.pose = POSE_NAMES.find((name) => name === values.get("pose")) ?? DEFAULT_POSE;
  spec.posture = number("posture", [0, 1, 0]);
  for (const name of SLIDER_NAMES) spec.sliders[name] = number(name, SLIDERS[name]);
  return spec;
}
