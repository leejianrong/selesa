/**
 * Draft garments from the design loop (docs/design-loop.md): flat pieces in centimetres,
 * y downwards, built like the bikinis and lingerie. Drafts are not worn and not in the app.
 * Once the owner approves a flat, it moves to patterns.ts or lingerie.ts.
 */
import type { Side } from "./lingerie.ts";
import type { Piece, Point } from "./patterns.ts";

export interface Draft {
  id: string;
  label: string;
  kind: "bikini" | "lingerie";
  /** Ids of entries in ~/selesa-references/garments/notes.md: words and URLs only. */
  inspiredBy: string[];
  /** How it would be cut and sewn: fabric, elastic and binding widths. */
  construction: string[];
  /** A picture in ~/selesa-references/garments/images this is drawn from; never in the repo. */
  reference?: string;
  front: Side;
  back?: Side;
}

const mirror = (points: Point[]) => points.map(([x, y]): Point => [-x, y]);
const pair = ({ corners, bow, sheer }: Piece & { sheer?: boolean }) => [
  { corners, bow, sheer },
  { corners: mirror(corners).reverse(), bow: [...bow.slice(0, -1).reverse(), bow[bow.length - 1]], sheer },
];

/** A polygon with each corner replaced by a small arc of radius `r` (cm), so no corner is sharp. */
export function rounded(corners: Point[], r: number, steps = 4): Piece {
  const out: Point[] = [];
  corners.forEach((c, i) => {
    const a = corners[(i + corners.length - 1) % corners.length], b = corners[(i + 1) % corners.length];
    const unit = (p: Point): Point => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]); return [(p[0] - c[0]) / d, (p[1] - c[1]) / d]; };
    const [u, v] = [unit(a), unit(b)];
    const cut = Math.min(r, Math.hypot(a[0] - c[0], a[1] - c[1]) / 2.2, Math.hypot(b[0] - c[0], b[1] - c[1]) / 2.2);
    const p0: Point = [c[0] + u[0] * cut, c[1] + u[1] * cut], p1: Point = [c[0] + v[0] * cut, c[1] + v[1] * cut];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, m = 1 - t;
      out.push([m * m * p0[0] + 2 * m * t * c[0] + t * t * p1[0], m * m * p0[1] + 2 * m * t * c[1] + t * t * p1[1]]);
    }
  });
  return { corners: out, bow: out.map(() => 0) };
}

type Step = { to: Point; bow?: number; scallops?: number };
/** A closed outline from `start` through each step's end point; the last step must return to `start`. A step with `scallops` is cut into that many small bowed edges. */
function poly(start: Point, steps: Step[]): Piece {
  const corners: Point[] = [start], bow: number[] = [];
  let from = start;
  steps.forEach(({ to, bow: b = 0, scallops: n = 1 }, i) => {
    for (let k = 1; k < n; k++) corners.push([from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);
    for (let k = 0; k < n; k++) bow.push(b);
    if (i < steps.length - 1) corners.push(to);
    from = to;
  });
  return { corners, bow };
}
const strap = (x: number, y: number, topX: number, topY: number): Point[][] => [[[-x, y], [-topX, topY]], [[x, y], [topX, topY]]];

export const DRAFTS: Draft[] = [
  {
    id: "scoop-crop-bralette",
    label: "Scoop crop bralette",
    kind: "lingerie",
    inspiredBy: ["Bralette101.jpeg (cream scoop crop bralette, flat), Back_of_a_typical_bralette.jpg"],
    reference: "Bralette101.jpeg",
    construction: [
      "One front piece, soft stretch jersey, straight top edge bound in a contrast tape",
      "Tiny bow at the middle of the top edge",
      "Skinny straps with a slider each; elastic hem that arches up in the middle",
      "Back not in the reference: drawn as a plain band",
    ],
    front: {
      pieces: [
        poly([-14, 0], [{ to: [14, 0], bow: -0.3 }, { to: [17, 12], bow: 0.6 }, { to: [-17, 12], bow: -1.4 }, { to: [-14, 0], bow: 0.6 }]),
        rounded([[-0.9, 0.2], [0.9, 0.2], [0.9, 1.6], [-0.9, 1.6]], 0.6, 3),
      ],
      straps: strap(11.5, 0.3, 9.5, -14),
    },
    back: {
      pieces: [poly([-16, 3], [{ to: [16, 3], bow: -0.3 }, { to: [17, 12], bow: 0.3 }, { to: [-17, 12], bow: -1.2 }, { to: [-16, 3], bow: 0.3 }])],
      straps: strap(9.5, 3, 9.5, -14),
    },
  },
  {
    id: "lace-triangle-bralette",
    label: "Lace triangle bralette",
    kind: "lingerie",
    inspiredBy: ["DIY_Lace_Bralette.jpg (black lace triangle bralette on a hanger)"],
    reference: "DIY_Lace_Bralette.jpg",
    construction: [
      "Two wide triangle cups in eyelash lace, scalloped on the outer edge, cut so the motifs mirror",
      "Cups lined with a neutral mesh so no skin shows through the lace under the cups",
      "Under-band: 3 cm elastic with a scalloped lower edge; thin elastic straps",
    ],
    front: {
      pieces: [
        ...[1, -1].map((m) => {
          const q = (x: number, y: number): Point => [x * m, y];
          const piece = poly(q(-9, 0), [{ to: q(-1.5, 13), bow: 0.4 }, { to: q(-16, 13), bow: 0 }, { to: q(-9, 0), bow: 0.45, scallops: 4 }]);
          return { ...piece, corners: m === 1 ? piece.corners : [...piece.corners].reverse(), bow: m === 1 ? piece.bow : [...piece.bow.slice(0, -1).reverse(), piece.bow[piece.bow.length - 1]], sheer: true };
        }),
        poly([-16, 13], [{ to: [16, 13] }, { to: [15.5, 16.5], bow: 0.3 }, { to: [-15.5, 16.5], bow: 0.5, scallops: 12 }, { to: [-16, 13], bow: 0.3 }]),
      ],
      straps: strap(9, 0, 7.5, -14),
    },
    back: {
      pieces: [poly([-16, 13], [{ to: [16, 13] }, { to: [15.5, 16.5], bow: 0.3 }, { to: [-15.5, 16.5], bow: 0.5, scallops: 12 }, { to: [-16, 13], bow: 0.3 }])],
      straps: strap(7, 13, 7.5, -14),
    },
  },
  {
    id: "longline-v-bralette",
    label: "Longline V crop bralette",
    kind: "lingerie",
    inspiredBy: ["Black_Bralette.jpg (black longline crop bralette, worn; only the front is visible)"],
    reference: "Black_Bralette.jpg",
    construction: [
      "One front piece, smooth stretch fabric, deep V neck, plain 8 cm band, no trim",
      "Thin straps near the outer edge",
      "Back not shown in the reference: drawn as a plain band",
    ],
    front: {
      pieces: [poly([-13, 0], [{ to: [0, 9] }, { to: [13, 0] }, { to: [15, 12], bow: 0.5 }, { to: [14.5, 20], bow: 0.3 }, { to: [-14.5, 20], bow: 0.4 }, { to: [-15, 12], bow: 0.3 }, { to: [-13, 0], bow: 0.5 }])],
      straps: strap(12, 0.2, 10.5, -14),
    },
    back: {
      pieces: [poly([-14.5, 9], [{ to: [14.5, 9] }, { to: [14.5, 20], bow: 0.3 }, { to: [-14.5, 20], bow: 0.4 }, { to: [-14.5, 9], bow: 0.3 }])],
      straps: strap(9, 9, 10.5, -14),
    },
  },
  {
    id: "string-triangle-top",
    label: "String triangle top",
    kind: "bikini",
    inspiredBy: ["Retailer text only (Simons halter string triangle, H&M halter set) and the shop mannequins in Colour_Bikinis.jpg: no clear picture yet"],
    reference: "Colour_Bikinis.jpg",
    construction: [
      "Two soft triangle cups, stretch swim fabric, lined, with slight padding pockets",
      "Thin halter strings tied at the neck; string through the foot tied at the back",
    ],
    front: {
      pieces: pair(poly([-8, 0.5], [{ to: [-1.5, 12.5], bow: 0.5 }, { to: [-15, 12.5], bow: 0.4 }, { to: [-8, 0.5], bow: 0.7 }])),
      straps: [[[-20, 12.5], [20, 12.5]], [[-8, 0.5], [-4, -14]], [[8, 0.5], [4, -14]]],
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
  return problems;
}
