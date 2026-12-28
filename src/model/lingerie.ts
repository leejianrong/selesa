/**
 * The lingerie sets as flat pieces, in centimetres with y downwards, built like
 * the bikinis (patterns.ts). Designs only: none of them is on a body yet.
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

/** Briefs: a solid middle, with lace over each hip. */
export const BRIEFS: Lingerie = {
  label: "Briefs",
  front: {
    pieces: [
      ...pair({ corners: [[-14, 0], [-7, 0], [-3, 17]], bow: [0, 0, -2.2], sheer: true }),
      { corners: [[-7, 0], [7, 0], [3, 17], [-3, 17]], bow: [0, 0, 0, 0] },
    ],
    straps: [],
  },
  back: {
    pieces: [
      { corners: [[-15, 0], [15, 0], [15, 3.5], [-15, 3.5]], bow: [0, 0, 0, 0], sheer: true },
      { corners: [[-15, 3.5], [15, 3.5], [0.3, 18], [-0.3, 18]], bow: [0, -4, 0, -4] },
    ],
    straps: [],
  },
};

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
        { corners: [[-14.5, 40], [14.5, 40], [3, 57], [-3, 57]], bow: [0, -2.4, 0, -2.4] },
      ],
      straps: straps([[-9, 0], [-8, -10]]),
    },
    back: {
      pieces: [
        { corners: [[-12.5, 19], [12.5, 19], [14.5, 40], [-14.5, 40]], bow: [-4, -1.6, 0, -1.6], sheer: true },
        { corners: [[-14.5, 40], [14.5, 40], [0.8, 58], [-0.8, 58]], bow: [0, -2.4, 0, -2.4] },
      ],
      straps: straps([[-12, 19.5], [-8, -10]]),
    },
  },
];
