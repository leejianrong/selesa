/**
 * The lingerie sets as flat pieces, in centimetres with y downwards, built like
 * the bikinis (patterns.ts). Designs only: none of them is on a body yet.
 * Briefs, and the foot of a bodysuit, are one sheet: one-piece.ts.
 * A sheer piece is drawn as lace; cups and crotch are always solid.
 */
import type { Piece, Point } from "./patterns.ts";

export type Part = Piece & { sheer?: boolean };
export interface Side {
  pieces: Part[];
  straps: Point[][];
}
export interface Lingerie {
  label: string;
  front: Side;
  back: Side;
}

const mirror = (points: Point[]) => points.map(([x, y]): Point => [-x, y]);
/** A part and its reflection in the middle line. */
const pair = ({ corners, bow, sheer }: Part): Part[] => [
  { corners, bow, sheer },
  { corners: mirror(corners).reverse(), bow: [...bow.slice(0, -1).reverse(), bow[bow.length - 1]], sheer },
];
const straps = (line: Point[]) => [line, mirror(line)];

export const LINGERIE: Lingerie[] = [
  {
    label: "Bralette",
    front: {
      pieces: [
        ...pair({ corners: [[-8.5, 0], [0, 13], [-14.5, 13]], bow: [0.7, 0, 1.2] }),
        { corners: [[-14.5, 13], [14.5, 13], [14, 18], [-14, 18]], bow: [0, 0, 0.5, 0], sheer: true },
      ],
      straps: straps([[-8.5, 0], [-7.5, -13]]),
    },
    back: {
      pieces: [{ corners: [[-14, 13], [14, 13], [14, 18], [-14, 18]], bow: [0, 0, 0, 0], sheer: true }],
      straps: straps([[-7, 13], [-7.5, -13]]),
    },
  },
  {
    label: "Underwire",
    front: {
      pieces: [
        ...pair({ corners: [[-16, 7], [-8, 2.5], [-1, 4], [-1.5, 13], [-9, 15], [-16, 11]], bow: [1.3, 0.9, 0.4, 1.6, 1.2, 0.4], sheer: true }),
        { corners: [[-17, 14.5], [17, 14.5], [17, 19.5], [-17, 19.5]], bow: [0, 0.3, 0.5, 0.3] },
      ],
      straps: [[[-7.5, 2.6], [-2, -11]], [[-9.2, 2.8], [-3.7, -11]], [[7.5, 2.6], [2, -11]], [[9.2, 2.8], [3.7, -11]]],
    },
    back: {
      pieces: [{ corners: [[-17, 8], [17, 8], [17, 19.5], [-17, 19.5]], bow: [0, 0.3, 0.5, 0.3] }],
      straps: [],
    },
  },
  {
    label: "Garter",
    front: {
      pieces: [
        ...pair({ corners: [[-16, 7], [-8, 2.5], [-1, 4], [-1.5, 13], [-9, 15], [-16, 11]], bow: [1.3, 0.9, 0.4, 1.6, 1.2, 0.4], sheer: true }),
        { corners: [[-17, 14.5], [17, 14.5], [17, 19.5], [-17, 19.5]], bow: [0, 0.3, 0.5, 0.3] },
        { corners: [[-15, 21], [15, 21], [15.5, 24.4], [-15.5, 24.4]], bow: [0, 0.2, 0, 0.2] },
        { corners: [[-15.5, 24.4], [15.5, 24.4], [20, 40], [-20, 40]], bow: [0, 0.4, 0.8, 0.4], sheer: true },
      ],
      straps: [[[-7.5, 2.6], [-2, -11]], [[-9.2, 2.8], [-3.7, -11]], [[7.5, 2.6], [2, -11]], [[9.2, 2.8], [3.7, -11]],
        [[-11, 24.4], [-12.5, 50]], [[11, 24.4], [12.5, 50]]],
    },
    back: {
      pieces: [{ corners: [[-17, 8], [17, 8], [17, 19.5], [-17, 19.5]], bow: [0, 0.3, 0.5, 0.3] }],
      straps: [],
    },
  },
  {
    label: "Camisole",
    front: {
      pieces: [
        { corners: [[-13.5, 0], [13.5, 0], [12, 16], [14, 30], [-14, 30], [-12, 16]], bow: [-1.8, -0.4, 0.3, 0, 0.3, -0.4] },
        { corners: [[-14, 30], [14, 30], [14.8, 35], [-14.8, 35]], bow: [0, 0, 0.6, 0], sheer: true },
      ],
      straps: straps([[-10, 0.7], [-8, -12]]),
    },
    back: {
      pieces: [
        { corners: [[-13.5, 4], [13.5, 4], [12, 16], [14, 30], [-14, 30], [-12, 16]], bow: [-1.2, -0.4, 0.3, 0, 0.3, -0.4] },
        { corners: [[-14, 30], [14, 30], [14.8, 35], [-14.8, 35]], bow: [0, 0, 0.6, 0], sheer: true },
      ],
      straps: straps([[-9, 4.5], [-8, -12]]),
    },
  },
  {
    label: "Bodysuit",
    front: {
      pieces: [
        { corners: [[-9, 0], [0, 10], [9, 0], [13.5, 11], [12.5, 19], [-12.5, 19], [-13.5, 11]], bow: [-0.8, -0.8, 0.4, 0, 0, 0, 0.4] },
        ...pair({ corners: [[-12.5, 19], [-6, 19], [-8, 40], [-14.5, 40]], bow: [0, 0, 0, -1.6], sheer: true }),
        { corners: [[-6, 19], [6, 19], [8, 40], [-8, 40]], bow: [0, 0, 0, 0] },
      ],
      straps: straps([[-9, 0], [-8, -10]]),
    },
    back: {
      pieces: [
        { corners: [[-12.5, 19], [12.5, 19], [14.5, 40], [-14.5, 40]], bow: [-4, -1.6, 0, -1.6], sheer: true },
      ],
      straps: straps([[-12, 19.5], [-8, -10]]),
    },
  },
];
