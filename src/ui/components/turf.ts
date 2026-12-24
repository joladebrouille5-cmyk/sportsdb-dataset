/**
 * The grass of the football pitch, seen from above: mown bands, blades, the earth showing in front of the goals,
 * and the floodlights of one side. Painted once per size on a canvas, then only copied: scrolling costs nothing.
 */
import { makeRng } from "../../core/rng";

export interface TurfColours { mown: string; raised: string; worn: string; blade: string; ink: string; light: string }

const BANDS = 10;

/** The pitches already painted, by size: a visit to the screen does not paint it again. */
const painted = new Map<string, HTMLCanvasElement>();

/** Grass `w` × `h` CSS pixels at a density of `dpr`. */
export function turf(w: number, h: number, dpr: number, c: TurfColours): HTMLCanvasElement {
  const key = `${w}x${h}@${dpr}`;
  let canvas = painted.get(key);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext("2d");
    if (g) {
      g.scale(dpr, dpr);
      paint(g, w, h, c);
    }
    // One size at a time is on a phone: an old one is only held for a turn of the screen.
    if (painted.size > 2) painted.clear();
    painted.set(key, canvas);
  }
  return canvas;
}

function paint(g: CanvasRenderingContext2D, w: number, h: number, c: TurfColours): void {
  // The same grass at every visit.
  const rng = makeRng(1905);
  const rand = (lo: number, hi: number) => lo + rng.next() * (hi - lo);
  /** A bell-shaped spread around 0, about ±1. */
  const spread = () => (rng.next() + rng.next() + rng.next() - 1.5) / 1.5;

  // Mown in bands, one way then the other.
  const band = h / BANDS;
  for (let i = 0; i < BANDS; i++) {
    g.fillStyle = i % 2 ? c.raised : c.mown;
    g.fillRect(0, Math.floor(i * band), w, Math.ceil(band) + 1);
  }

  // Patches of thicker and thinner grass, then the blades.
  const dab = (x: number, y: number, r: number, colour: string, alpha: number) => {
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, colour);
    fill.addColorStop(1, "transparent");
    g.globalAlpha = alpha;
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let i = 0; i < 130; i++) {
    dab(rand(0, w), rand(0, h), rand(14, 46), i % 2 ? c.ink : c.blade, i % 2 ? 0.09 : 0.045);
  }
  g.lineWidth = 0.9;
  const blades = Math.round((w * h) / 14);
  for (const [colour, alpha] of [[c.blade, 0.14], [c.ink, 0.18]] as const) {
    g.strokeStyle = colour;
    g.globalAlpha = alpha;
    g.beginPath();
    for (let i = 0; i < blades / 2; i++) {
      const x = rand(0, w);
      const y = rand(0, h);
      g.moveTo(x, y);
      g.lineTo(x + rand(-1.2, 1.2), y - rand(1.4, 4));
    }
    g.stroke();
  }

  // Worn to the earth where the keeper stands, around the penalty spot and at the kick-off.
  const wear = (cx: number, cy: number, rx: number, ry: number, dabs: number, alpha: number) => {
    for (let i = 0; i < dabs; i++) dab(cx + spread() * rx, cy + spread() * ry, rand(3, 11), c.worn, rand(0.3, 1) * alpha);
    g.fillStyle = c.worn;
    g.globalAlpha = alpha * 0.9;
    for (let i = 0; i < dabs * 5; i++) g.fillRect(cx + spread() * rx * 1.15, cy + spread() * ry * 1.15, 1.4, 1.4);
  };
  for (const [goal, inwards] of [[8, 1], [h - 8, -1]] as const) {
    wear(w / 2, goal + inwards * 15, w * 0.17, 20, 110, 0.46);
    wear(w / 2, goal + inwards * h * 0.105, 18, 13, 30, 0.34);
  }
  wear(w / 2, h / 2, 28, 22, 30, 0.22);

  // The floodlights: warm from the top left, the far side left in the evening.
  const beam = g.createLinearGradient(0, 0, w, h * 0.8);
  beam.addColorStop(0, c.light);
  beam.addColorStop(0.55, "transparent");
  g.globalAlpha = 0.18;
  g.fillStyle = beam;
  g.fillRect(0, 0, w, h);
  dab(-w * 0.05, h * 0.05, w * 1.05, c.light, 0.24);
  dab(-w * 0.1, h * 0.6, w * 0.85, c.light, 0.13);
  const dusk = g.createLinearGradient(0, h * 0.15, w, h * 0.9);
  dusk.addColorStop(0.3, "transparent");
  dusk.addColorStop(1, c.ink);
  g.globalAlpha = 0.62;
  g.fillStyle = dusk;
  g.fillRect(0, 0, w, h);
  // The stands shade the edges.
  for (const [x0, y0, x1, y1] of [[0, 0, 22, 0], [w, 0, w - 22, 0], [0, h, 0, h - 26], [0, 0, 0, 18]] as const) {
    const edge = g.createLinearGradient(x0, y0, x1, y1);
    edge.addColorStop(0, c.ink);
    edge.addColorStop(1, "transparent");
    g.globalAlpha = 0.45;
    g.fillStyle = edge;
    g.fillRect(0, 0, w, h);
  }
  g.globalAlpha = 1;
}
