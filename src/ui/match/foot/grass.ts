/**
 * The grass of the match, seen from above and lying along the screen: mown across, worn in front of the goals. Painted
 * once, then only looked at through the camera (see field.ts); the chalk is drawn with the players, always sharp.
 */
import { makeRng } from "../../../core/rng";
import type { TurfColours } from "../../components/turf";
import { LENGTH, RUNOFF, WIDTH } from "./field";

/** Pixels a metre. */
export const PPM = 12;
const BANDS = 20;

export function grass(c: TurfColours): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  const [w, h] = [LENGTH + 2 * RUNOFF.x, WIDTH + 2 * RUNOFF.y];
  canvas.width = w * PPM;
  canvas.height = h * PPM;
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  g.scale(PPM, PPM);
  const rng = makeRng(1904);
  const rand = (lo: number, hi: number) => lo + rng.next() * (hi - lo);
  const spread = () => (rng.next() + rng.next() + rng.next() - 1.5) / 1.5;
  const dab = (x: number, y: number, r: number, colour: string, alpha: number) => {
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, colour);
    fill.addColorStop(1, "transparent");
    g.globalAlpha = alpha;
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  g.fillStyle = c.mown;
  g.fillRect(0, 0, w, h);
  const band = LENGTH / BANDS;
  g.fillStyle = c.raised;
  for (let i = -2; i < BANDS + 2; i += 2) g.fillRect(RUNOFF.x + i * band, 0, band, h);
  // Mown the other way too, hardly seen: the squares of a kept pitch.
  g.globalAlpha = 0.16;
  for (let i = 0; i < 13; i += 2) g.fillRect(0, (i * h) / 13, w, h / 13);

  for (let i = 0; i < 170; i++) {
    const light = i % 2 === 0;
    dab(rand(0, w), rand(0, h), rand(3, 10), light ? c.ink : c.blade, light ? 0.1 : 0.05);
  }
  g.lineWidth = 0.08;
  for (const [colour, alpha] of [[c.blade, 0.13], [c.ink, 0.15]] as const) {
    g.strokeStyle = colour;
    g.globalAlpha = alpha;
    g.beginPath();
    for (let i = 0; i < 11_000; i++) {
      const [x, y] = [rand(0, w), rand(0, h)];
      g.moveTo(x, y);
      g.lineTo(x + rand(-0.12, 0.12), y - rand(0.15, 0.4));
    }
    g.stroke();
  }

  const wear = (x: number, y: number, rx: number, ry: number, dabs: number, alpha: number) => {
    for (let i = 0; i < dabs; i++) dab(RUNOFF.x + x + spread() * rx, RUNOFF.y + y + spread() * ry, rand(0.5, 1.7), c.worn, rand(0.3, 1) * alpha);
  };
  for (const [goal, inwards] of [[0, 1], [LENGTH, -1]] as const) {
    wear(goal + inwards * 2.4, WIDTH / 2, 2.2, 5.4, 110, 0.2);
    wear(goal + inwards * 11, WIDTH / 2, 1.1, 1.3, 18, 0.24);
  }
  wear(LENGTH / 2, WIDTH / 2, 2.4, 2.4, 26, 0.16);
  // Where the linesmen run.
  for (const y of [-1.6, WIDTH + 1.6]) wear(LENGTH / 2, y, LENGTH / 2, 0.5, 160, 0.16);

  // The floodlights reach the middle, the edges stay in the evening.
  dab(w * 0.5, h * 0.42, w * 0.5, c.light, 0.16);
  for (const [x0, y0, x1, y1, a] of [[0, h, 0, h * 0.62, 0.42], [0, 0, 0, h * 0.2, 0.3], [0, 0, w * 0.12, 0, 0.4], [w, 0, w * 0.88, 0, 0.4]] as const) {
    const edge = g.createLinearGradient(x0, y0, x1, y1);
    edge.addColorStop(0, c.ink);
    edge.addColorStop(1, "transparent");
    g.globalAlpha = a;
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h);
  }
  return canvas;
}
