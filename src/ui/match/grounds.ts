/** Where each club plays at home: always the same stadium, chosen by the club itself. */
import { hashSeed } from "../../core/rng";

export interface Ground {
  src: string;
  /** Seen from the other end: the photo turned over. */
  flip: boolean;
  /** Where the far edge of the grass is on the photo, as a share of its height: above it, only stands and lights. */
  edge: number;
}

/**
 * The photos of the catalogue where no stand spells the name or the motto of a real club: those are for its players'
 * badges only. The letters of the sixth, « Ti amo », would read backwards.
 */
const PHOTOS = [
  { file: 7, edge: 0.655, turns: true },
  { file: 8, edge: 0.575, turns: true },
  { file: 11, edge: 0.57, turns: true },
  { file: 9, edge: 0.715, turns: true },
  { file: 6, edge: 0.52, turns: false },
];
const GROUNDS: Ground[] = PHOTOS.flatMap(({ file, edge, turns }) =>
  [false, ...(turns ? [true] : [])].map((flip) => ({ src: `img/stades/${file}.webp`, flip, edge })),
);

/** The height of every photo, in its own pixels: known before it loads, so that nothing is measured or drawn too early. */
export const GROUND_HEIGHT = 720;

/** `club` is what never changes about it: the id of a rival, the founding date of the player's club. */
export const groundOf = (club: string | number): Ground => GROUNDS[hashSeed("stade", club) % GROUNDS.length]!;
