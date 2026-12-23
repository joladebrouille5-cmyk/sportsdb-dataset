/**
 * The football pitch as the camera of the main stand sees it, in metres: `x` along it from the home goal (0) to the away
 * goal (105), `y` across it from the far touchline (0) to the near one (68), `z` up. Pure geometry.
 */
export const LENGTH = 105;
export const WIDTH = 68;
/** The grass painted around the lines: behind the goals, behind the touchlines. */
export const RUNOFF = { x: 8, y: 6 } as const;
/** Players, ball and goals are drawn larger than life, as in any game seen from this far. */
export const GOAL = { half: 5.6, height: 3.7, depth: 3.2 } as const;
/** The screens of the far touchline: how far behind it, and how tall. */
export const BOARDS = { y: -3.4, height: 2.3 } as const;

export interface View {
  /** The picture, in CSS pixels. */
  width: number;
  height: number;
  /** Where along the pitch the camera points, in metres. */
  x: number;
  zoom: number;
  /** The point the zoom goes to, in metres: the middle of the picture without one. */
  fx?: number;
  fy?: number;
  /** How far the picture is moved up, in pixels, to make room at its foot. */
  lift: number;
}

/** What a view comes to: k = f / (z0 + depth) pixels for a metre, then a zoom around a point. */
export interface Lens { cx: number; x: number; f: number; top: number; rise: number; zoom: number; dx: number; dy: number }

/** From the eye to the near touchline, in metres: the farther, the flatter the perspective. */
const EYE = 118;
/** The length of the pitch on view, at its middle. */
const ACROSS = 50;
/** Where the far touchline and the near one stand in the height of the picture. */
const FAR = 0.385;
const NEAR = 0.985;

export function lens(v: View): Lens {
  const f = (v.width / ACROSS) * (EYE + WIDTH / 2);
  const [near, far] = [f / EYE, f / (EYE + WIDTH)];
  const rise = ((NEAR - FAR) * v.height) / (near - far);
  const top = FAR * v.height - rise * far;
  const flat: Lens = { cx: v.width / 2, x: v.x, f, top: top - v.lift, rise, zoom: 1, dx: 0, dy: 0 };
  if (v.zoom === 1) return flat;
  const aim = v.fx === undefined ? { x: v.width / 2, y: v.height * 0.62 } : project(flat, v.fx, v.fy ?? WIDTH / 2);
  // The point aimed at comes a little closer to the middle as the picture grows.
  const pull = Math.min(1, (v.zoom - 1) * 0.6);
  const goal = { x: aim.x + (v.width / 2 - aim.x) * pull, y: aim.y + (v.height * 0.58 - v.lift - aim.y) * pull * 0.6 };
  return { ...flat, zoom: v.zoom, dx: goal.x - aim.x * v.zoom, dy: goal.y - aim.y * v.zoom };
}

/** A point of the pitch in the picture, and how many pixels a metre is there. */
export function project(l: Lens, x: number, y: number, z = 0): { x: number; y: number; k: number } {
  const k = l.f / (EYE + WIDTH - y);
  const px = l.cx + (x - l.x) * k;
  // Seen from above, a height is a little foreshortened.
  const py = l.top + l.rise * k - z * k * 0.92;
  return { x: px * l.zoom + l.dx, y: py * l.zoom + l.dy, k: k * l.zoom };
}

/** The same lens for the painted grass, `ppm` pixels a metre: a CSS matrix3d, with its origin at the top left. */
export function turfMatrix(l: Lens, ppm: number): number[] {
  // k = f / w with w = EYE + WIDTH - y: everything multiplied by w is linear in x and y.
  const s = 1 / ppm;
  const w0 = EYE + WIDTH + RUNOFF.y;
  const row = (x: number, y: number, one: number) => [x * s, y * s, one - x * RUNOFF.x - y * 0];
  // Before the zoom: X = cx·w + (x − l.x)·f, Y = top·w + rise·f.
  const [xx, xy, x1] = row(l.f, -l.cx, l.cx * w0 - l.x * l.f) as [number, number, number];
  const [yx, yy, y1] = row(0, -l.top, l.top * w0 + l.rise * l.f) as [number, number, number];
  const [wx, wy, w1] = row(0, -1, w0) as [number, number, number];
  const z = l.zoom;
  // Divided by w0, so that no figure of the matrix is huge.
  return [
    (xx * z + l.dx * wx) / w0, (yx * z + l.dy * wx) / w0, 0, wx / w0,
    (xy * z + l.dx * wy) / w0, (yy * z + l.dy * wy) / w0, 0, wy / w0,
    0, 0, 1, 0,
    (x1 * z + l.dx * w1) / w0, (y1 * z + l.dy * w1) / w0, 0, w1 / w0,
  ];
}
