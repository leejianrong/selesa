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

/** A teardrop cup: narrow at the top, full and round at the foot. */
const CUP = rounded([[-11.5, 2], [-3.5, 1.5], [-1.5, 13], [-14.5, 14.5]], 5.5, 6);

export const DRAFTS: Draft[] = [
  {
    id: "scoop-bralette",
    label: "Scoop bralette",
    kind: "lingerie",
    inspiredBy: ["Bralette / lace"],
    construction: [
      "Cups: stretch mesh, lined; upper edge bound with 11 mm picot elastic, set flat",
      "Band: stretch lace, 4 cm deep, scalloped lower edge kept; 1 cm elastic at the top",
      "Straps: 1 cm strap elastic with a slider each, joined to the cup at its top corner",
    ],
    front: {
      pieces: [
        ...pair(CUP),
        { corners: [[-14, 14], [14, 14], [14, 18], [-14, 18]], bow: [0, 0.4, 0.5, 0.4], sheer: true },
      ],
      straps: [[[-9, 3.4], [-7.5, -13]], [[9, 3.4], [7.5, -13]]],
    },
    back: {
      pieces: [{ corners: [[-14, 12], [14, 12], [14, 18], [-14, 18]], bow: [0, 0.4, 0.5, 0.4], sheer: true }],
      straps: [[[-7, 12], [-7.5, -13]], [[7, 12], [7.5, -13]]],
    },
  },
  {
    id: "round-triangle",
    label: "Round triangle top",
    kind: "bikini",
    inspiredBy: ["Triangle top, construction"],
    construction: [
      "Two triangles, stretch swim fabric, lined; corners rounded at 3 cm",
      "Every edge bound with 1 cm self-fabric binding; 5 mm elastic along the foot",
      "Strings: 6 mm tubular cord, 48 in halter tie and 24 in back ties, through a casing at the foot",
    ],
    front: {
      pieces: pair(rounded([[-8, 0.5], [-1.5, 13], [-15, 13]], 3, 6)),
      straps: [[[-20, 13], [20, 13]], [[-8, 0.5], [-4, -14]], [[8, 0.5], [4, -14]]],
    },
  },
  {
    id: "longline-bralette",
    label: "Longline bralette",
    kind: "lingerie",
    inspiredBy: ["Bralette / lace"],
    construction: [
      "Cups: stretch mesh, lined; upper edge 11 mm picot elastic, set flat",
      "Band: stretch lace 9 cm deep at the middle front, scalloped hem kept; 1 cm elastic at the top",
      "Straps: 1 cm strap elastic with sliders; hook-and-eye at the back, 3 rows",
    ],
    front: {
      pieces: [
        ...pair(CUP),
        { corners: [[-14, 14.5], [14, 14.5], [14.5, 23], [-14.5, 23]], bow: [0, 0.4, 0.8, 0.4], sheer: true },
      ],
      straps: [[[-9, 3], [-7.5, -13]], [[9, 3], [7.5, -13]]],
    },
    back: {
      pieces: [{ corners: [[-14.5, 12], [14.5, 12], [14.5, 23], [-14.5, 23]], bow: [0, 0.4, 0.8, 0.4], sheer: true }],
      straps: [[[-7, 12], [-7.5, -13]], [[7, 12], [7.5, -13]]],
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
