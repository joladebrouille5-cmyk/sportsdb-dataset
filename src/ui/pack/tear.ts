/**
 * Where a pouch tears: along the bias of the game, from its right side near the top to its left side near the foot.
 * For the clip-path of its two halves, and for the line of light that runs ahead of the tear.
 */
type Point = readonly [number, number];

/** The pack's picture, in the units the packs are drawn in (scripts/packs/pouch.py). */
const W = 106;
const H = 154;
const TEETH = 26;

/** A tear is never straight: the same uneven teeth at every opening (a fixed noise, not a draw). */
const jag = (i: number, seed: number) => (((Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1) + 1) % 1 - 0.5;

/** The line at 45° through the middle of the pack, from right to left, moved by `shift` units down and to the right. */
function line(shift: number, seed: number): Point[] {
  return Array.from({ length: TEETH + 1 }, (_, i): Point => {
    const x = W + 4 - ((W + 8) * i) / TEETH;
    const off = jag(i, seed) * 2.4 + jag(i >> 2, seed + 5) * 2.6 + shift;
    return [x + off, W / 2 + H / 2 - x + off];
  });
}

const EDGE = line(0, 1);
/** In hundredths of the picture, as clip-path wants them. */
const polygon = (points: Point[]) =>
  `polygon(${points.map(([x, y]) => `${((x / W) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`).join(", ")})`;

/** The two halves of the foil. */
export const HALVES = {
  top: polygon([[-5, -5], [W + 5, -5], ...EDGE]),
  foot: polygon([...EDGE, [-5, H + 5], [W + 5, H + 5]]),
};
/** The bare aluminium that shows along each half where the print has torn away. */
export const RIMS = {
  top: polygon([...EDGE, ...line(-2, 2).reverse()]),
  foot: polygon([...EDGE, ...line(2, 3).reverse()]),
};
/** The tear as an SVG path, in the units of the picture. */
export const TEAR_BOX = `0 0 ${W} ${H}`;
export const TEAR_PATH = `M${EDGE.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}`;
