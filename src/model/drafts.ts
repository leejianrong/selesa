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
        ...pair({ corners: [[-14, 4], [-1, 3], [-1.5, 14], [-13, 14]], bow: [1.6, 0.5, 1.2, 0.8] }),
        { corners: [[-14, 14], [14, 14], [14, 18], [-14, 18]], bow: [0, 0.4, 0.5, 0.4], sheer: true },
      ],
      straps: [[[-9, 3.4], [-7.5, -13]], [[9, 3.4], [7.5, -13]]],
    },
    back: {
      pieces: [{ corners: [[-14, 12], [14, 12], [14, 18], [-14, 18]], bow: [0, 0.4, 0.5, 0.4], sheer: true }],
      straps: [[[-7, 12], [-7.5, -13]], [[7, 12], [7.5, -13]]],
    },
  },
];

const POINTED_BELOW = 35;
const SMALLEST_EDGE = 0.8;

/** Why a draft would not be good to cut and sew, or would look pointed. Empty when none. */
export function draftProblems(draft: Draft): string[] {
  const problems: string[] = [];
  for (const [name, side] of [["front", draft.front], ["back", draft.back]] as const) {
    side?.pieces.forEach((piece, p) => {
      const { corners, bow } = piece;
      if (corners.length < 3 || bow.length !== corners.length) problems.push(`${name} piece ${p}: corners and bows do not match`);
      corners.forEach((c, i) => {
        const a = corners[(i + corners.length - 1) % corners.length], b = corners[(i + 1) % corners.length];
        const [ux, uy, vx, vy] = [a[0] - c[0], a[1] - c[1], b[0] - c[0], b[1] - c[1]];
        const length = Math.hypot(ux, uy) * Math.hypot(vx, vy);
        const angle = (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (length || 1)))) * 180) / Math.PI;
        if (Math.hypot(vx, vy) < SMALLEST_EDGE) problems.push(`${name} piece ${p}: edge ${i} is under ${SMALLEST_EDGE} cm`);
        if (angle < POINTED_BELOW) problems.push(`${name} piece ${p}: corner ${i} is pointed (${angle.toFixed(0)} degrees)`);
      });
      if (bow.some((b) => Math.abs(b) > 4)) problems.push(`${name} piece ${p}: a bow over 4 cm reads as a bulge`);
    });
    side?.straps.forEach((strap, s) => {
      if (strap.length !== 2) problems.push(`${name} strap ${s}: a string runs straight, so two points`);
    });
  }
  if (!draft.construction.length) problems.push("no construction notes");
  if (!draft.inspiredBy.length) problems.push("no reference noted");
  return problems;
}
