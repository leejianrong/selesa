/**
 * Draft garments from the design loop (docs/design-loop.md): flat pieces in centimetres,
 * y downwards. Drafts are not worn and not in the app. Once the owner approves a flat, it moves
 * to patterns.ts or lingerie.ts. The drawing keeps what the references show: gathers, contrast
 * binding, rings, bows, charms, prints, cutouts and scalloped lace.
 */
import type { Piece, Point } from "./patterns.ts";

export interface DraftPart extends Piece {
  /** Lace: drawn as a net. The fitted garment lines it, so nothing under a cup or crotch shows skin. */
  sheer?: boolean;
  /** Every edge bound in the trim colour. */
  bind?: boolean;
  /** An opening: drawn as the background. */
  hole?: boolean;
  /** Short lines that read as gathered, ruched fabric. */
  gather?: Point[][];
}
export interface Extra {
  kind: "ring" | "bow" | "charm" | "bar" | "bead";
  at: Point;
}
export interface DraftSide {
  pieces: DraftPart[];
  /** Strings and straps: straight lines. */
  straps: Point[][];
  extras?: Extra[];
  /** Width of the strings, cm. */
  cord?: number;
}
export type Print = "stripe" | "gingham" | "dots" | "flower" | "leopard" | "knit";
export interface Colourway {
  name: string;
  fabric: string;
  trim: string;
  print?: Print;
}
export interface Draft {
  id: string;
  label: string;
  kind: "bikini" | "lingerie";
  /** Ids of entries in ~/selesa-references/garments/notes.md: words and URLs only. */
  inspiredBy: string[];
  /** Pictures in ~/selesa-references (outside the repo) this is drawn from. */
  reference?: string[];
  /** What the reference seems to be made of, and what the drawing cannot show yet. */
  construction: string[];
  colourways: Colourway[];
  front: DraftSide;
  back?: DraftSide;
}

const mirror = (points: Point[]) => points.map(([x, y]): Point => [-x, y]);
const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** A part and its reflection in the middle line. */
const pair = (part: DraftPart): DraftPart[] => [
  part,
  { ...part, corners: mirror(part.corners).reverse(), bow: [...part.bow.slice(0, -1).reverse(), part.bow[part.bow.length - 1]], gather: part.gather?.map(mirror) },
];

type Step = { to: Point; bow?: number; scallops?: number };
/** A closed outline from `start` through each step's end point; the last step must return to `start`. A step with `scallops` is cut into that many bowed edges. */
function poly(start: Point, steps: Step[], flags: Partial<DraftPart> = {}): DraftPart {
  const corners: Point[] = [start], bow: number[] = [];
  let from = start;
  steps.forEach(({ to, bow: b = 0, scallops: n = 1 }, i) => {
    for (let k = 1; k < n; k++) corners.push(lerp(from, to, k / n));
    for (let k = 0; k < n; k++) bow.push(b);
    if (i < steps.length - 1) corners.push(to);
    from = to;
  });
  return { corners, bow, ...flags };
}
/** Lines from `n` points along a-b, each part of the way `k` towards `focus`: reads as gathers. */
const fan = (a: Point, b: Point, focus: Point, n: number, k: number): Point[][] =>
  Array.from({ length: n }, (_, i) => {
    const p = lerp(a, b, (i + 1) / (n + 1));
    return [p, lerp(p, focus, k)];
  });
const strings = (...lines: Point[][]) => lines;

// ---- Tops ---------------------------------------------------------------------------------
const A: Point = [-8, 0.5], B: Point = [-1.5, 12.5], C: Point = [-15, 12.5];
const triangle = (flags: Partial<DraftPart>, bows = [-0.5, 0.3, -0.7]) =>
  pair(poly(A, [{ to: B, bow: bows[0] }, { to: C, bow: bows[1] }, { to: A, bow: bows[2] }], flags));
const halter = (neck = 2): Point[][] => strings([[-17, 12.5], [17, 12.5]], [A, [-neck, -11]], [[8, 0.5], [neck, -11]]);

const triangleTop = (id: string, label: string, ref: string[], colourways: Colourway[], over: { gather?: boolean; bind?: boolean; extras?: Extra[]; construction: string[]; cross?: boolean; cord?: number }): Draft => ({
  id, label, kind: "bikini", inspiredBy: ["Owner's screenshots, 2026-12-30"], reference: ref, colourways,
  construction: over.construction,
  front: {
    pieces: triangle({ bind: over.bind, gather: over.gather ? fan(C, B, [-8, 3], 7, 0.3) : undefined }),
    straps: over.cross ? strings([[-17, 12.5], [17, 12.5]], [A, [5, -11.5]], [[8, 0.5], [-5, -11.5]]) : halter(),
    extras: [...(over.extras ?? []), { kind: "bow", at: over.cross ? [5, -11.5] : [0, -12.5] }, ...(over.cross ? [{ kind: "bow" as const, at: [-5, -11.5] as Point }] : []), { kind: "bow", at: [-17, 12.5] }, { kind: "bow", at: [17, 12.5] }],
    cord: over.cord ?? 0.5,
  },
});

const stripes: Colourway[] = [
  { name: "Blue and pink stripe", fabric: "#c8a3d8", trim: "#4d6fc2", print: "stripe" },
  { name: "Orange stripe", fabric: "#f08a5d", trim: "#d9532c", print: "stripe" },
  { name: "Gingham", fabric: "#f3f3e8", trim: "#7fb2c9", print: "gingham" },
  { name: "Hibiscus", fabric: "#f06aa6", trim: "#ffb3d1", print: "flower" },
  { name: "Leopard", fabric: "#a77b4d", trim: "#2c2018", print: "leopard" },
  { name: "Red", fabric: "#d3202e", trim: "#d3202e" },
];

// ---- Bottoms ------------------------------------------------------------------------------
const ties = (halfWidth: number, y = 0.4): Point[][] => strings([[-halfWidth, y], [-17, y]], [[halfWidth, y], [17, y]]);
const tieBows: Extra[] = [{ kind: "bow", at: [-17, 0.4] }, { kind: "bow", at: [17, 0.4] }];

export const DRAFTS: Draft[] = [
  triangleTop("ruched-triangle-top", "Ruched triangle top", [
    "screenshots/Screenshot from 2026-12-30 21-31-53.png", "screenshots/Screenshot from 2026-12-30 21-32-01.png"], stripes, {
    gather: true,
    construction: [
      "Two triangles in stretch fabric (stripe, gingham, print or plain), foot gathered on elastic so it ruches",
      "Thin halter strings tied at the neck; string through the foot, tied at the back",
      "Not drawn yet: the real gathers are soft folds, here only lines",
    ],
  }),
  {
    id: "ruched-tie-bottom",
    label: "Ruched side-tie bottom",
    kind: "bikini",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-31-42.png", "screenshots/Screenshot from 2026-12-30 21-32-01.png"],
    colourways: stripes,
    construction: [
      "High-cut front: a narrow panel, gathered down the middle, with thin strings tied in bows at the hips",
      "Back: the same panel, narrower, gathered; a thong back is the same drawing with a narrower strip",
    ],
    front: {
      pieces: [poly([-10, 0], [{ to: [10, 0], bow: 0.3 }, { to: [3, 15], bow: -2.4 }, { to: [-3, 15], bow: 0.9 }, { to: [-10, 0], bow: -2.4 }], { gather: fan([-8.5, 1], [8.5, 1], [0, 14.5], 9, 0.8) })],
      straps: ties(10), extras: tieBows, cord: 0.5,
    },
    back: {
      pieces: [poly([-10, 0], [{ to: [10, 0], bow: 0.3 }, { to: [1.8, 17], bow: -2.4 }, { to: [-1.8, 17], bow: 0.6 }, { to: [-10, 0], bow: -2.4 }], { gather: fan([-8.5, 1], [8.5, 1], [0, 17], 9, 0.55) })],
      straps: ties(10), extras: tieBows, cord: 0.5,
    },
  },
  triangleTop("bound-triangle-top", "Bound triangle top", [
    "screenshots/Screenshot from 2026-12-30 21-34-04.png", "screenshots/Screenshot from 2026-12-30 21-33-45.png"], [
    { name: "Green, yellow binding", fabric: "#1f9a3f", trim: "#f2d21c" },
    { name: "Denim, red binding", fabric: "#2f5f9e", trim: "#d3202e" },
    { name: "Black, white binding", fabric: "#26232b", trim: "#f4f1f5" },
  ], {
    bind: true,
    extras: [{ kind: "bead", at: [0, 12.5] }],
    construction: [
      "Triangles lined; every edge bound with a contrast binding about 8 mm wide",
      "Strings in the binding colour; one small button or bead at the centre of the foot string",
    ],
  }),
  {
    id: "bound-high-cut-bottom",
    label: "Bound high-cut bottom",
    kind: "bikini",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-34-04.png", "screenshots/Screenshot from 2026-12-30 21-33-45.png"],
    colourways: [
      { name: "Green, yellow binding", fabric: "#1f9a3f", trim: "#f2d21c" },
      { name: "Denim, red binding", fabric: "#2f5f9e", trim: "#d3202e" },
      { name: "Black, white binding", fabric: "#26232b", trim: "#f4f1f5" },
    ],
    construction: ["One sheet, a narrow waistband, very high leg cut, every edge bound in the contrast colour", "Back is cut cheeky: a narrow centre and legs cut high"],
    front: { pieces: [poly([-13, 0], [{ to: [13, 0], bow: 0.2 }, { to: [13, 2], bow: 0.2 }, { to: [2.8, 14.5], bow: -3 }, { to: [-2.8, 14.5], bow: 0.7 }, { to: [-13, 2], bow: -3 }, { to: [-13, 0], bow: 0.2 }], { bind: true })], straps: [] },
    back: { pieces: [poly([-13, 0], [{ to: [13, 0], bow: 0.2 }, { to: [13, 2], bow: 0.2 }, { to: [3, 16], bow: -2.6 }, { to: [-3, 16], bow: 0.7 }, { to: [-13, 2], bow: -2.6 }, { to: [-13, 0], bow: 0.2 }], { bind: true })], straps: [] },
  },
  triangleTop("ring-tie-triangle-top", "Ring and tie triangle top", [
    "screenshots/Screenshot from 2026-12-30 21-34-55.png", "screenshots/Screenshot from 2026-12-30 21-36-06.png"], [
    { name: "Mint print", fabric: "#a8d8c8", trim: "#f4f1f5", print: "knit" },
    { name: "Orange dots", fabric: "#f4781f", trim: "#ffffff", print: "dots" },
    { name: "White", fabric: "#f4f1f5", trim: "#f4f1f5" },
  ], {
    gather: true,
    extras: [{ kind: "ring", at: [-16, 12.5] }, { kind: "ring", at: [16, 12.5] }, { kind: "ring", at: [-8, 1] }, { kind: "ring", at: [8, 1] }],
    construction: ["Triangles with a small gathered foot; metal or plastic rings join the cups to the strings", "Strings in the main colour or white, tied at the neck and back"],
  }),
  {
    id: "ring-thong-bottom",
    label: "Ring thong bottom",
    kind: "bikini",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-34-55.png", "screenshots/Screenshot from 2026-12-30 21-35-22.png"],
    colourways: [
      { name: "Mint print", fabric: "#a8d8c8", trim: "#f4f1f5", print: "knit" },
      { name: "Orange dots", fabric: "#f4781f", trim: "#ffffff", print: "dots" },
      { name: "White", fabric: "#f4f1f5", trim: "#f4f1f5" },
    ],
    construction: ["A small front triangle; strings at the hips pass through a chain of three rings, then tie in a bow", "Thong back: a narrow triangle that tapers to a strip between the cheeks"],
    front: {
      pieces: [poly([-6.5, 0], [{ to: [6.5, 0], bow: 0.2 }, { to: [2, 12], bow: -1.4 }, { to: [-2, 12], bow: 0.5 }, { to: [-6.5, 0], bow: -1.4 }])],
      straps: ties(6.5),
      extras: [...[8.4, 10, 11.6].flatMap((x) => [{ kind: "ring" as const, at: [x, 0.4] as Point }, { kind: "ring" as const, at: [-x, 0.4] as Point }]), ...tieBows],
      cord: 0.45,
    },
    back: {
      pieces: [poly([-6.5, 0], [{ to: [6.5, 0], bow: 0.2 }, { to: [1.4, 15], bow: -1.6 }, { to: [-1.4, 15], bow: 0.5 }, { to: [-6.5, 0], bow: -1.6 }])],
      straps: ties(6.5),
      extras: [...[8.4, 10, 11.6].flatMap((x) => [{ kind: "ring" as const, at: [x, 0.4] as Point }, { kind: "ring" as const, at: [-x, 0.4] as Point }]), ...tieBows],
      cord: 0.45,
    },
  },
  triangleTop("cross-halter-top", "Cross halter top", [
    "screenshots/Screenshot from 2026-12-30 21-30-00.png", "screenshots/Screenshot from 2026-12-30 21-30-38.png"], [
    { name: "Green shine", fabric: "#2f6b45", trim: "#2f6b45" },
    { name: "Brown", fabric: "#4a3328", trim: "#4a3328" },
    { name: "Black", fabric: "#26232b", trim: "#26232b" },
  ], {
    construction: ["Small triangles; the halter strings cross over the chest and tie behind the neck", "The brown reference is a wider fabric cross; this draws the string version"],
    cross: true,
  }),
  {
    id: "twist-bandeau-top",
    label: "Twist bandeau with keyhole",
    kind: "bikini",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-28-09.png"],
    colourways: [
      { name: "Olive", fabric: "#7e8f3f", trim: "#7e8f3f" },
      { name: "Black", fabric: "#26232b", trim: "#26232b" },
      { name: "Cream", fabric: "#efe4cf", trim: "#efe4cf" },
    ],
    construction: ["A short band, twisted at the centre front, with a keyhole opening below the twist", "Ties at the back; the reference's real cut is an inch deeper at the sides: check against the picture"],
    front: {
      pieces: [
        poly([-16, 0], [{ to: [16, 0], bow: 0.5 }, { to: [16, 8.5], bow: 0.5 }, { to: [-16, 8.5], bow: 0.6 }, { to: [-16, 0], bow: 0.5 }], { gather: [...fan([-5, 0.5], [5, 0.5], [0, 4], 7, 0.7), ...fan([-5, 8], [5, 8], [0, 4.5], 7, 0.7)] }),
        poly([-1.4, 3], [{ to: [1.4, 3], bow: 0.8 }, { to: [1.4, 6.5], bow: 0.8 }, { to: [-1.4, 6.5], bow: 0.8 }, { to: [-1.4, 3], bow: 0.8 }], { hole: true }),
      ],
      straps: strings([[-16, 4.2], [-20, 4.2]], [[16, 4.2], [20, 4.2]]),
      extras: [{ kind: "bow", at: [-20, 4.2] }, { kind: "bow", at: [20, 4.2] }],
    },
  },
  triangleTop("crochet-link-top", "Crochet triangle with link", ["screenshots/Screenshot from 2026-12-30 21-27-13.png"], [
    { name: "Sand knit", fabric: "#8fb7a8", trim: "#c78b5a", print: "knit" },
    { name: "Cream knit", fabric: "#efe4cf", trim: "#b89a6a", print: "knit" },
  ], {
    extras: [{ kind: "bar", at: [0, 12.5] }],
    cord: 0.35,
    construction: ["Crocheted or knit triangles in stripes, thin string, a small gold bar link at the centre of the foot string", "Not drawn: the stitch texture; the print stands in for it"],
  }),
  {
    id: "lace-underwire-bra",
    label: "Lace underwire bra with cutout",
    kind: "lingerie",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-29-42.png"],
    colourways: [{ name: "White", fabric: "#f4f1f5", trim: "#ece6dd" }, { name: "Black", fabric: "#2b272e", trim: "#2b272e" }, { name: "Blush", fabric: "#e8b4b8", trim: "#e8b4b8" }],
    construction: [
      "Cups in embroidered lace with a scalloped top edge, lined so nothing shows skin through the lace; underwired",
      "Double halter straps from the inner corners of the cups; a plain band with a rounded cutout at the side",
      "Not drawn: the embroidery on the lace, the wire channel",
    ],
    front: {
      pieces: [
        ...pair(poly([-16, 7], [{ to: [-8, 2.5], bow: 1.3 }, { to: [-1, 4], bow: 0.9, scallops: 5 }, { to: [-1.5, 13], bow: 0.4 }, { to: [-9, 15], bow: 1.6 }, { to: [-16, 11], bow: 1.2 }, { to: [-16, 7], bow: 0.4 }], { sheer: true })),
        poly([-17, 14.5], [{ to: [17, 14.5] }, { to: [17, 19.5], bow: 0.3 }, { to: [-17, 19.5], bow: 0.5 }, { to: [-17, 14.5], bow: 0.3 }]),
        poly([-15, 15.4], [{ to: [-9.5, 15.4], bow: 0.5 }, { to: [-9.5, 18.6], bow: 0.5 }, { to: [-15, 18.6], bow: 0.5 }, { to: [-15, 15.4], bow: 0.5 }], { hole: true }),
      ],
      straps: strings([[-7.5, 2.6], [-2, -11]], [[-9.2, 2.8], [-3.7, -11]], [[7.5, 2.6], [2, -11]], [[9.2, 2.8], [3.7, -11]]),
      extras: [{ kind: "bow", at: [0, 14.5] }],
      cord: 0.45,
    },
    back: {
      pieces: [poly([-17, 8], [{ to: [17, 8] }, { to: [17, 19.5], bow: 0.3 }, { to: [-17, 19.5], bow: 0.5 }, { to: [-17, 8], bow: 0.3 }])],
      straps: strings([[-4, 8], [-1.5, -11]], [[4, 8], [1.5, -11]]),
      cord: 0.45,
    },
  },
  {
    id: "lace-garter-skirt",
    label: "Lace garter skirt",
    kind: "lingerie",
    inspiredBy: ["Owner's screenshots, 2026-12-30"],
    reference: ["screenshots/Screenshot from 2026-12-30 21-29-42.png"],
    colourways: [{ name: "White", fabric: "#f4f1f5", trim: "#ece6dd" }, { name: "Black", fabric: "#2b272e", trim: "#2b272e" }, { name: "Blush", fabric: "#e8b4b8", trim: "#e8b4b8" }],
    construction: [
      "A solid waistband with a lace overskirt in a scalloped hem, and two garter straps with clips on each side",
      "Worn over solid briefs: the skirt is sheer and covers no crotch of its own",
    ],
    front: {
      pieces: [
        poly([-15, 0], [{ to: [15, 0] }, { to: [15.5, 3.4], bow: 0.2 }, { to: [-15.5, 3.4], bow: 0.2 }, { to: [-15, 0], bow: 0.2 }]),
        poly([-15.5, 3.4], [{ to: [15.5, 3.4] }, { to: [20, 19], bow: 0.4 }, { to: [-20, 19], bow: 0.8, scallops: 9 }, { to: [-15.5, 3.4], bow: 0.4 }], { sheer: true }),
      ],
      straps: strings([[-11, 3.4], [-12.5, 29]], [[11, 3.4], [12.5, 29]]),
      extras: [{ kind: "charm", at: [-12.5, 29] }, { kind: "charm", at: [12.5, 29] }],
      cord: 0.8,
    },
  },
];

/** Why a draft's data is not usable. Empty when fine. Shape is judged by eye, not here. */
export function draftProblems(draft: Draft): string[] {
  const problems: string[] = [];
  for (const [name, side] of [["front", draft.front], ["back", draft.back]] as const) {
    side?.pieces.forEach(({ corners, bow }, p) => {
      if (corners.length < 3 || bow.length !== corners.length) problems.push(`${name} piece ${p}: corners and bows do not match`);
    });
  }
  if (!draft.construction.length) problems.push("no construction notes");
  if (!draft.inspiredBy.length) problems.push("no reference noted");
  if (!draft.colourways.length) problems.push("no colourway");
  return problems;
}
