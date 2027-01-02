/**
 * The bra styles, as data: how each cup holds the breast (read by softbody.ts) and
 * where its fabric goes (read by bra.ts and drawn by viewer.ts). A new style is an
 * entry here and its checks in tests/bra.test.ts. Lengths are in metres; `a` and
 * `b` are the cup's half width and half height.
 */
export interface Support {
  /** How much of the hang the cup takes back, 0 to 1. */
  lift: number;
  /** Lifts the whole cup further, in b. */
  raise: number;
  /** Space in the cup, against the breast's volume. */
  room: number;
  /** A cup's depth is at most this many times its half width. */
  deepest: number;
  /** Least half width, against the breast's footprint. */
  wide: number;
  /** b against a. */
  tall: number;
  /** Moves the cups towards each other, in a, but no further than `MOST_PUSH`. */
  push: number;
  /** Stops the two breasts at the midline, for cups that press them together. */
  apart: boolean;
  /** Rounds of evening out what the cup does to the skin, so that nothing stands proud. */
  ease: number;
  /** The cup stops holding this far above its centre, in b. */
  top: number;
}

export interface Cut {
  /** The band reaches this far under and over its line, which is the foot of the lower cup. */
  band: { below: number; above: number };
  /** Half width, where it sits out from the cup's centre (in a), and the limits of its distance from the midline. */
  strap: { half: number; out: number; from: number; to: number; /** A halter: its distance from the midline up at the neck. */ neck?: number };
  /**
   * The top edge. At the cup's centre it is `height` b above it, and never less than
   * `clear` above the nipple. It rises `slope` b for each a towards the armpit,
   * between `inner` and `outer`.
   */
  neckline: { height: number; clear: number; slope: number; inner: number; outer: number };
  /** For a neckline steep enough to cut past the nipple, clear it where the nipple is. */
  steep?: boolean;
  /** The lowest the top edge comes, above the band's line. */
  gore: number;
  /** How far the cups reach towards the armpit, in a; null goes all round the body. */
  side: number | null;
  /** A bikini or lingerie: fabric of its own laid over the body (drape.ts), replacing the shorts. */
  bottom?: boolean;
}

export interface Style extends Support, Cut {
  label: string;
  /** How firmly it holds a breast while moving, 0 (a string triangle) to 1 (a sports bra): bounce.ts. */
  hold: number;
  /** Which of a designer's artwork goes on it (server/app.ts, DESIGN_KINDS). */
  kind: "bra" | "bikini" | "lingerie";
  /** A triangle top's own margin round each nipple (m), where it is smaller than `ALWAYS_COVERED`. */
  covered?: number;
  /** Gathered fabric: the shader ripples the bottom. */
  ruched?: true;
}

/** Metres. A large cup pushed by its own width would drive the breasts into each other. */
export const MOST_PUSH = 0.016;
/** Whatever the cut, this far round each nipple is always covered. */
export const ALWAYS_COVERED = 0.035;

/** The colours offered for a bra, bikini or lingerie set. */
// New colours go on the end: a saved or shared link holds an index into this list.
export const BRA_COLOURS = {
  Plum: "#5d4a86", Black: "#2b272e", White: "#eeeaf0", Red: "#a8323e", Blush: "#d99a9c",
  Green: "#1f9a3f", Yellow: "#f2d21c", Denim: "#2f5f9e", Orange: "#f4781f", Mint: "#a8d8c8",
  Olive: "#7e8f3f", Cream: "#efe4cf", Lilac: "#c8a3d8", Pink: "#f06aa6",
};
export type BraColour = keyof typeof BRA_COLOURS;
/** A look from the reference drafts: fabric, the second colour (null matches) and a print (index into PRINTS). */
export interface Look { name: string; fabric: BraColour; trim: BraColour | null; print?: number }
/** Looks for the sets that came from drafts. Other styles offer none. */
export const LOOKS: Partial<Record<StyleName, Look[]>> = {
  ruched: [
    { name: "Blue stripe", fabric: "Lilac", trim: "Denim", print: 1 },
    { name: "Orange stripe", fabric: "Orange", trim: "Red", print: 1 },
    { name: "Gingham", fabric: "Cream", trim: "Denim", print: 2 },
    { name: "Hibiscus", fabric: "Pink", trim: "Blush", print: 6 },
    { name: "Leopard", fabric: "Olive", trim: "Black", print: 4 },
    { name: "Red", fabric: "Red", trim: null },
  ],
  bound: [
    { name: "Green, yellow binding", fabric: "Green", trim: "Yellow" },
    { name: "Denim, red binding", fabric: "Denim", trim: "Red" },
    { name: "Black, white binding", fabric: "Black", trim: "White" },
  ],
  thong: [
    { name: "Mint knit", fabric: "Mint", trim: "White", print: 5 },
    { name: "Orange dots", fabric: "Orange", trim: "White", print: 3 },
    { name: "White", fabric: "White", trim: null },
  ],
  twist: [
    { name: "Olive", fabric: "Olive", trim: null },
    { name: "Black", fabric: "Black", trim: null },
    { name: "Cream", fabric: "Cream", trim: null },
  ],
  underwire: [{ name: "White", fabric: "White", trim: null }, { name: "Black", fabric: "Black", trim: null }, { name: "Blush", fabric: "Blush", trim: null }],
  garter: [{ name: "White", fabric: "White", trim: null }, { name: "Black", fabric: "Black", trim: null }, { name: "Blush", fabric: "Blush", trim: null }],
};

export const STYLES = {
  soft: {
    label: "Soft cup",
    kind: "bra",
    hold: 0.75,
    lift: 0.45, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.45,
    band: { below: 0.024, above: 0.006 },
    strap: { half: 0.0085, out: 0.3, from: 0.06, to: 0.105 },
    neckline: { height: 0.3, clear: ALWAYS_COVERED, slope: 0.4, inner: -0.5, outer: 1 },
    gore: -1, side: 1.08,
  },
  /** Cups pushed together, and a deep V between them. */
  plunge: {
    label: "Plunge",
    kind: "bra",
    hold: 0.8,
    lift: 0.65, raise: 0.06, room: 1.2, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0.22, apart: true, ease: 35, top: 0.35,
    band: { below: 0.018, above: 0.004 },
    strap: { half: 0.0065, out: 0.5, from: 0.065, to: 0.105 },
    neckline: { height: 0.3, clear: ALWAYS_COVERED + 0.004, slope: 0.85, inner: -2, outer: 0.55 },
    steep: true, gore: 0.014, side: 1.08,
  },
  /** A shelf from below: the highest lift, a low level edge and wide-set straps. */
  balconette: {
    label: "Balconette",
    kind: "bra",
    hold: 0.85,
    lift: 0.72, raise: 0.12, room: 1.14, deepest: 1.1, wide: 1.06, tall: 0.82, push: 0, apart: false, ease: 25, top: 0.2,
    band: { below: 0.022, above: 0.006 },
    strap: { half: 0.0065, out: 0.85, from: 0.07, to: 0.105 },
    neckline: { height: 0.2, clear: ALWAYS_COVERED, slope: 0.06, inner: -1, outer: 1 },
    gore: 0.03, side: 1.08,
  },
  /** Holds the breast close to the chest under a high-necked crop top. */
  sports: {
    label: "Sports",
    kind: "bra",
    hold: 1,
    lift: 0.5, raise: 0, room: 1.05, deepest: 0.86, wide: 1.13, tall: 1, push: 0, apart: true, ease: 45, top: 1,
    band: { below: 0.04, above: 0.008 },
    strap: { half: 0.019, out: 0.25, from: 0.065, to: 0.105 },
    neckline: { height: 0.95, clear: 0.065, slope: 0.2, inner: -0.4, outer: 0.6 },
    gore: -1, side: null,
  },
  /** Two small sliding triangles on strings, tied up at the neck: little lift. */
  triangle: {
    label: "Triangle bikini",
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  /** The triangle top with a high-cut, narrow bottom tied at the hips (owner's screenshots). */
  ruched: {
    label: "Ruched set",
    covered: 0.028,
    ruched: true,
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  /** The triangle top with a high-cut bottom, as drawn with a binding in a second colour. */
  bound: {
    label: "Bound set",
    covered: 0.028,
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  /** The triangle top with a thong bottom: a narrow strip between the cheeks. */
  thong: {
    label: "Thong set",
    covered: 0.028,
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  crochet: {
    label: "Crochet set",
    covered: 0.028,
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  /** The halter strings cross over the chest and tie behind the neck. */
  cross: {
    label: "Cross halter set",
    covered: 0.028,
    ruched: true,
    kind: "bikini",
    hold: 0.1,
    lift: 0.28, raise: 0, room: 1.3, deepest: 1.15, wide: 1.02, tall: 0.95, push: 0, apart: false, ease: 0, top: 0.4,
    band: { below: 0.003, above: 0.0028 },
    strap: { half: 0.0028, out: 0, from: 0.03, to: 0.14, neck: 0.05 },
    neckline: { height: 0.9, clear: 0.068, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: 0.9, bottom: true,
  },
  /** Lingerie (lingerie.ts): soft things that hold a little, laid over the body like the bikinis. */
  bralette: {
    label: "Bralette set",
    kind: "lingerie",
    hold: 0.35,
    lift: 0.34, raise: 0, room: 1.25, deepest: 1.1, wide: 1.05, tall: 0.92, push: 0, apart: true, ease: 30, top: 0.5,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  underwire: {
    label: "Lace underwire set",
    kind: "lingerie",
    hold: 0.35,
    lift: 0.34, raise: 0, room: 1.25, deepest: 1.1, wide: 1.05, tall: 0.92, push: 0, apart: true, ease: 30, top: 0.5,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  garter: {
    label: "Lace garter set",
    kind: "lingerie",
    hold: 0.35,
    lift: 0.34, raise: 0, room: 1.25, deepest: 1.1, wide: 1.05, tall: 0.92, push: 0, apart: true, ease: 30, top: 0.5,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  camisole: {
    label: "Camisole set",
    kind: "lingerie",
    hold: 0.25,
    lift: 0.2, raise: 0, room: 1.3, deepest: 1.1, wide: 1.1, tall: 0.95, push: 0, apart: true, ease: 35, top: 0.7,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  bodysuit: {
    label: "Bodysuit",
    kind: "lingerie",
    hold: 0.45,
    lift: 0.3, raise: 0, room: 1.22, deepest: 1.05, wide: 1.08, tall: 0.95, push: 0, apart: true, ease: 35, top: 0.6,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  /** A strapless band of fabric that presses a little. */
  bandeau: {
    label: "Bandeau bikini",
    kind: "bikini",
    hold: 0.4,
    lift: 0.32, raise: 0, room: 1.18, deepest: 1, wide: 1.1, tall: 0.9, push: 0, apart: true, ease: 30, top: 0.6,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
  twist: {
    label: "Twist bandeau",
    kind: "bikini",
    hold: 0.4,
    lift: 0.32, raise: 0, room: 1.18, deepest: 1, wide: 1.1, tall: 0.9, push: 0, apart: true, ease: 30, top: 0.6,
    band: { below: 0.008, above: 0.006 },
    strap: { half: 0.0028, out: 0, from: 0.06, to: 0.105 },
    neckline: { height: 0.55, clear: 0.052, slope: 0, inner: 0, outer: 0 },
    gore: -1, side: null, bottom: true,
  },
} satisfies Record<string, Style>;

export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as StyleName[];

/** The margin round each nipple that a style always covers (m). */
export const marginOf = (name: StyleName): number => (STYLES[name] as Style).covered ?? ALWAYS_COVERED;
export const DEFAULT_STYLE: StyleName = "soft";
