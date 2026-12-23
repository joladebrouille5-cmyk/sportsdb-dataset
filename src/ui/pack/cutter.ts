/**
 * Paints the foil that moves while a pack is cut open: the strip that curls away, and the lip of the pouch that opens
 * under it. Two small canvases drawn in slices from the pack's own picture; the rest of the pouch never changes, and
 * stays an image. The shapes are in foil.ts.
 */
import { CUT_Y, dip, EDGE, PICTURE, ribbon, type Node } from "./foil";

export interface FoilParts {
  /** The strip and the blade, over a wide margin for the curls. */
  strip: HTMLCanvasElement;
  /** The band of the front foil that hangs as the mouth opens. */
  lip: HTMLCanvasElement;
  /** The inside of the back foil, and the light that comes out as the cut goes. */
  mouth: HTMLElement;
  slit: HTMLElement;
  /** The picture of the pack, and the strip seen from behind. */
  front: HTMLImageElement;
  inside: HTMLImageElement;
}

export interface FoilState {
  /** How far it is cut, and from which side: from the left (1) or from the right (−1). */
  p: number;
  dir: 1 | -1;
  /** The mouth, and the strip once it is off. */
  open: number;
  fly: number;
}

/** What the canvases show, in units of the pouch's picture. Also in pack-opening.css. */
export const STRIP_BOX = { left: -34, top: CUT_Y - 74, width: 174, height: 88 };
export const LIP_BOX = { left: 0, top: CUT_Y - 1, width: PICTURE.width, height: 17 };
const MAX_DPR = 2;
/** Where the light of the slit is anchored, in its own picture: the edge the cut starts from. */
const SLIT_EDGE = (22 + EDGE.from) / 150;

export type Cutter = (state: FoilState) => void;

export function createCutter(parts: FoilParts, width: number): Cutter {
  const { strip, lip, mouth, slit, front, inside } = parts;
  const root = getComputedStyle(document.documentElement);
  const colour = (name: string) => root.getPropertyValue(`--${name}`).trim();
  const silver = colour("silver-1");
  const ivory = colour("ivory");
  const ink = colour("ink");
  const scale = (width / PICTURE.width) * Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const contexts = ([[strip, STRIP_BOX], [lip, LIP_BOX]] as const).map(([canvas, box]) => {
    canvas.width = Math.round(box.width * scale);
    canvas.height = Math.round(box.height * scale);
    return canvas.getContext("2d")!;
  });
  const [onStrip, onLip] = contexts as [CanvasRenderingContext2D, CanvasRenderingContext2D];

  /** Pixels of the pictures per unit: they are all as wide as the pouch's. */
  const px = () => front.naturalWidth / PICTURE.width;
  const wipe = (ctx: CanvasRenderingContext2D) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  };
  /** The place on the pouch of what is `m` units from the side the cut starts on. */
  const across = (m: number, dir: 1 | -1) => (dir > 0 ? m : PICTURE.width - m);

  function paintStrip({ p, dir, fly }: FoilState): void {
    const ctx = onStrip;
    wipe(ctx);
    if (!front.naturalWidth) return;
    const k = px();
    const tip = EDGE.from + (EDGE.to - EDGE.from) * p;
    // Units of the pouch to pixels of the canvas.
    const X = (x: number) => (x - STRIP_BOX.left) * scale;
    const Y = (y: number) => (y - STRIP_BOX.top) * scale;

    // What still holds, in one piece.
    if (p < 1) {
      const from = dir > 0 ? tip : 0;
      const length = PICTURE.width - tip;
      ctx.drawImage(front, from * k, 0, length * k, CUT_Y * k, X(from), Y(0), length * scale, CUT_Y * scale);
    }
    if (p <= 0) return;

    // What is cut, slice by slice, the farthest from the eye first.
    const nodes = ribbon(tip, fly);
    const slices = nodes.slice(1).map((b, i): [Node, Node] => [nodes[i]!, b]).sort((a, b) => a[0].z - b[0].z);
    for (const [a, b] of slices) {
      const angle = (a.angle + b.angle) / 2;
      const facing = Math.cos(angle) > 0;
      // Closer to the eye, a little taller.
      const near = 1 + (a.z + b.z) / 380;
      const long = b.s - a.s;
      // From its left end to its right one: the slice leans with the climb of the ribbon, and may be seen from behind.
      const [l, r] = dir > 0 ? [b, a] : [a, b];
      const from = across(tip - l.x, dir);
      const to = across(tip - r.x, dir);
      ctx.setTransform(
        ((to - from) * scale) / long, ((l.up - r.up) * scale) / long, 0, scale * near,
        X(from), Y((CUT_Y * (1 - near)) / 2 - l.up),
      );
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      // A hair longer than its place: the next one covers the joint.
      const over = 0.35;
      ctx.drawImage(facing ? front : inside, across(tip - l.s, dir) * k, 0, (long + over) * k, CUT_Y * k, 0, 0, long + over, CUT_Y);
      // It takes the light as it turns: a lamp on each side of the stand, and the dark between them.
      const turn = Math.abs(Math.cos(angle));
      ctx.globalCompositeOperation = "source-atop";
      ctx.globalAlpha = Math.min(0.72, (facing ? 0.5 : 0.62) * (1 - turn) + (facing ? 0 : 0.12));
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0, long + over, CUT_Y);
      const lamp = (at: number, w: number) => Math.exp(-(((((angle % 6.283) - at) / w) ** 2)));
      const shine = 0.62 * lamp(0.72, 0.2) + 0.7 * lamp(2.55, 0.24) + 0.5 * lamp(4.0, 0.2) + 0.5 * lamp(5.7, 0.2);
      if (shine > 0.03) {
        ctx.globalAlpha = shine;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, long + over, CUT_Y);
      }
      // The bare edge the blade has left.
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = silver;
      ctx.fillRect(0, CUT_Y - 0.55, long + over, 0.55);
    }

    // The blade: a point of light where the foil gives way.
    if (p > 0.004 && p < 1) {
      const x = X(across(tip, dir));
      const y = Y(CUT_Y);
      ctx.setTransform(1, 0, 0, 1, x, y);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
      for (const [r, flat, force] of [[13, 1, 0.5], [22, 0.12, 0.8], [3.4, 1, 1]] as const) {
        const light = ctx.createRadialGradient(0, 0, 0, 0, 0, r * scale);
        // The token is written #rrggbb.
        light.addColorStop(0, ivory);
        light.addColorStop(0.3, `${ivory}66`);
        light.addColorStop(1, `${ivory}00`);
        ctx.setTransform(1, 0, 0, flat, x, y);
        ctx.globalAlpha = force;
        ctx.fillStyle = light;
        ctx.fillRect(-r * scale, -r * scale, 2 * r * scale, 2 * r * scale);
      }
    }
  }

  function paintLip({ p, dir, open }: FoilState): void {
    const ctx = onLip;
    wipe(ctx);
    if (!front.naturalWidth) return;
    const k = px();
    const tip = EDGE.from + (EDGE.to - EDGE.from) * p;
    const foot = LIP_BOX.top + LIP_BOX.height;
    const slice = 1;
    for (let m = 0; m < PICTURE.width; m += slice) {
      const a = dip(m, p, open);
      const b = dip(m + slice, p, open);
      const x = dir > 0 ? m : PICTURE.width - m - slice;
      const [l, r] = dir > 0 ? [a, b] : [b, a];
      // The foil leans out as it hangs: it is seen shorter, its foot does not move.
      const tall = foot - CUT_Y;
      const squeeze = (tall - (l + r) / 2) / tall;
      ctx.setTransform(scale, (r - l) * scale, 0, squeeze * scale, x * scale, (CUT_Y + l - LIP_BOX.top) * scale);
      ctx.globalAlpha = 1;
      ctx.drawImage(front, x * k, CUT_Y * k, (slice + 0.3) * k, (tall + 0.6) * k, 0, 0, slice + 0.3, tall + 0.6);
      if (m + slice > tip || m < EDGE.from) continue;
      const hang = Math.min(1, a / 5);
      // Leaning out, it looks at the lights; under its edge, its own thickness.
      ctx.globalAlpha = 0.16 * hang;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, slice + 0.1, 5);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = ink;
      ctx.fillRect(0, 0.6, slice + 0.1, 0.5);
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = silver;
      ctx.fillRect(0, 0, slice + 0.1, 0.62);
    }
  }

  return (state) => {
    paintStrip(state);
    paintLip(state);
    mouth.style.transform = `scaleY(${(0.12 + 0.88 * state.open).toFixed(3)})`;
    slit.style.transformOrigin = `${((state.dir > 0 ? SLIT_EDGE : 1 - SLIT_EDGE) * 100).toFixed(1)}% 89.3%`;
    slit.style.transform = `scale(${Math.max(0.001, state.p).toFixed(3)}, ${(0.35 + 0.35 * state.p + 0.5 * state.fly).toFixed(3)})`;
  };
}
