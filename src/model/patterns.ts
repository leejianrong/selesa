/**
 * The bikinis as flat pieces, in centimetres with y downwards. A piece is a few
 * corners joined by straight or gently curved edges, so that no edge can come out
 * jagged. These are the designs; putting them on a body comes after. The bottoms are
 * one sheet each: one-piece.ts.
 */
import { BOUND_ONE, RUCHED_ONE, THONG_ONE, type OnePiece } from "./one-piece.ts";

export type Point = [number, number];

export interface Piece {
  corners: Point[];
  /** How far each edge, from its corner to the next, bows outwards; 0 is straight. */
  bow: number[];
}

export interface Bikini {
  label: string;
  top: { pieces: Piece[]; strings: Point[][]; ties: Point[] };
  /** The bottom's one sheet; the plain bikini bottom if none. */
  bottom?: OnePiece;
  /** The halter strings cross over the chest and tie behind the neck. */
  cross?: boolean;
  /** How much of the usual cup the triangle covers (1 if not given); the nipples are still always covered. */
  small?: number;
  /** Gold rings where the strings meet the fabric. */
  rings?: boolean;
  /** The top is a band wrapped round the body, not two cups. */
  /** A small gold bar or a bead at the middle of the string under the bust. */
  link?: "bar" | "bead";
  band?: boolean;
  /** The band is twisted at the front, with an opening below the twist. */
  keyhole?: boolean;
}

/** A piece and its reflection in the middle line. */
const pair = ({ corners, bow }: Piece): Piece[] => [
  { corners, bow },
  // Reflected, the corners run the other way round, so the edges do too.
  { corners: corners.map(([x, y]): Point => [-x, y]).reverse(), bow: [...bow.slice(0, -1).reverse(), bow[bow.length - 1]] },
];

const TRIANGLE_TOP: Bikini["top"] = {
  pieces: pair({ corners: [[-8, 0], [-1.5, 13], [-14.5, 13]], bow: [0, 0.6, 0] }),
  strings: [[[-20, 13], [20, 13]], [[-8, 0], [-4, -14]], [[8, 0], [4, -14]]],
  ties: [[-4, -14], [4, -14], [-20, 13], [20, 13]],
};

export const BIKINIS: Bikini[] = [
  {
    label: "Triangle",
    top: {
      // Point up, and a level foot that the string under the bust runs along.
      pieces: pair({ corners: [[-8, 0], [-1.5, 13], [-14.5, 13]], bow: [0, 0.6, 0] }),
      strings: [
        [[-20, 13], [20, 13]],
        [[-8, 0], [-4, -14]],
        [[8, 0], [4, -14]],
      ],
      ties: [[-4, -14], [4, -14], [-20, 13], [20, 13]],
    },
  },
  { label: "Ruched", top: TRIANGLE_TOP, bottom: RUCHED_ONE, small: 0.7 },
  { label: "Bound", top: TRIANGLE_TOP, bottom: BOUND_ONE, small: 0.7, link: "bead" },
  { label: "Crochet", top: TRIANGLE_TOP, small: 0.6, link: "bar" },
  { label: "Thong", top: TRIANGLE_TOP, bottom: THONG_ONE, small: 0.55, rings: true },
  { label: "Cross", top: TRIANGLE_TOP, bottom: RUCHED_ONE, cross: true, small: 0.5 },
  {
    label: "Bandeau",
    band: true,
    top: {
      pieces: [{ corners: [[-15, 1], [15, 1], [15, 11], [-15, 11]], bow: [0.6, 0, 0.6, 0] }],
      strings: [[[-15, 6], [-21, 6]], [[15, 6], [21, 6]]],
      ties: [[-21, 6], [21, 6]],
    },
  },
  {
    label: "Twist",
    band: true,
    keyhole: true,
    top: {
      pieces: [{ corners: [[-15, 1], [15, 1], [15, 11], [-15, 11]], bow: [0.6, 0, 0.6, 0] }],
      strings: [[[-15, 6], [-21, 6]], [[15, 6], [21, 6]]],
      ties: [[-21, 6], [21, 6]],
    },
  },
];

/** A piece's outline as an SVG path: lines, and one curve for each bowed edge. */
export function outline({ corners, bow }: Piece): string {
  const at = ([x, y]: Point) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  const edges = corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length];
    if (!bow[i]) return `L ${at(to)}`;
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy);
    // The corners go clockwise on screen, so this side of an edge is outwards.
    const control: Point = [(from[0] + to[0]) / 2 + (2 * bow[i] * dy) / length, (from[1] + to[1]) / 2 - (2 * bow[i] * dx) / length];
    return `Q ${at(control)} ${at(to)}`;
  });
  return `M ${at(corners[0])} ${edges.join(" ")} Z`;
}

/** The point `t` of the way along the edge that starts at corner `i`, as `outline` draws it. */
export function edgePoint({ corners, bow }: Piece, i: number, t: number): Point {
  const from = corners[i], to = corners[(i + 1) % corners.length];
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  // A quadratic curve's middle is half way to its control point.
  const swell = (length && bow[i] * 4 * t * (1 - t)) / (length || 1);
  return [from[0] + dx * t + swell * dy, from[1] + dy * t - swell * dx];
}
