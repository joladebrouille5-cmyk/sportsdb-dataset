/**
 * Paints the foil that moves while a pack is cut open. Only what changes its shape is drawn at every frame, in slices
 * from the pack's own picture: the curl of the strip, on a small canvas that goes along with the blade, and the lip of
 * the pouch that opens behind it. The rest is made of images that slide. The shapes are in foil.ts.
 */
import { CUT_Y, dip, EDGE, PICTURE, ribbon } from "./foil";

export interface FoilParts {
  /** The strip still in place: a window that closes as the blade goes, over a picture that does not move. */
  hold: HTMLElement;
  held: HTMLElement;
  /** What has been cut of it, and flies off in the end; the point of light on the blade. */
  strip: HTMLElement;
  curl: HTMLCanvasElement;
  blade: HTMLElement;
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

/** What the canvases show, in units of the pouch's picture; the curl's is around the blade. Also in pack-opening.css. */
export const CURL_BOX = { left: -23, top: CUT_Y - 66, width: 46, height: 70 };
const LIP_BOX = { top: CUT_Y - 1, height: 17 };
const MAX_DPR = 2;
/** Units of the lip drawn in one piece. */
const LIP_SLICE = 6;
/** Where the light of the slit is anchored, in its own picture: the edge the cut starts from. */
const SLIT_EDGE = (22 + EDGE.from) / 150;

/** Where the blade is, from the left of the pouch's picture. */
export const bladeAt = ({ p, dir }: Pick<FoilState, "p" | "dir">): number => {
  const tip = EDGE.from + (EDGE.to - EDGE.from) * p;
  return dir > 0 ? tip : PICTURE.width - tip;
};

/** A piece of the curl, flat: where it starts from, which way it goes, and the light it takes. */
interface Slice {
  s: number; long: number; x: number; up: number; z: number;
  along: number; climb: number; near: number;
  facing: boolean;
  /** White over it (up to 1) or the dark (down to −1). */
  light: number;
}

/** The curl in slices, the farthest from the eye first. */
function slicesOf(length: number, fly: number, piece?: number): Slice[] {
  const nodes = ribbon(length, fly, piece);
  return nodes
    .slice(1)
    .map((b, i): Slice => {
      const a = nodes[i]!;
      const long = b.s - a.s;
      const angle = (a.angle + b.angle) / 2;
      const facing = Math.cos(angle) > 0;
      // It takes the light as it turns: a lamp on each side of the stand, and the dark between them.
      const turn = Math.abs(Math.cos(angle));
      const lamp = (at: number, wide: number) => Math.exp(-((((angle % 6.283) - at) / wide) ** 2));
      const shine = 0.62 * lamp(0.72, 0.2) + 0.7 * lamp(2.55, 0.24) + 0.5 * lamp(4.0, 0.2) + 0.5 * lamp(5.7, 0.2);
      const shade = Math.min(0.72, (facing ? 0.5 : 0.62) * (1 - turn) + (facing ? 0 : 0.12));
      return {
        s: a.s, long, x: a.x, up: a.up, z: a.z, along: (b.x - a.x) / long, climb: (b.up - a.up) / long,
        // Closer to the eye, a little taller.
        near: 1 + (a.z + b.z) / 380,
        facing, light: shine - shade,
      };
    })
    .sort((a, b) => a.z - b.z);
}

export function createCutter(parts: FoilParts, width: number): (state: FoilState) => void {
  const { hold, held, curl, blade, lip, mouth, slit, front, inside } = parts;
  const root = getComputedStyle(document.documentElement);
  const colour = (name: string) => root.getPropertyValue(`--${name}`).trim();
  const silver = colour("silver-1");
  const ink = colour("ink");
  const unit = width / PICTURE.width;
  const scale = unit * Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const canvasOf = (w: number, h: number, canvas = document.createElement("canvas")) => {
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    return canvas;
  };
  const onCurl = canvasOf(CURL_BOX.width, CURL_BOX.height, curl).getContext("2d")!;
  const onLip = canvasOf(PICTURE.width, LIP_BOX.height, lip).getContext("2d")!;

  /**
   * A band of a picture at the very size it is drawn at: nothing is scaled down again at every frame. The strip has the
   * bare edge the blade leaves already on it.
   */
  const band = (picture: HTMLImageElement, top: number, height: number, bare = false) => {
    const canvas = canvasOf(PICTURE.width, height);
    const k = picture.naturalWidth / PICTURE.width;
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(picture, 0, top * k, PICTURE.width * k, height * k, 0, 0, PICTURE.width * scale, height * scale);
    if (bare) {
      ctx.globalCompositeOperation = "source-atop";
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = silver;
      ctx.fillRect(0, (height - 0.55) * scale, canvas.width, 0.55 * scale);
    }
    return canvas;
  };
  let bands: { front: HTMLCanvasElement; inside: HTMLCanvasElement; lip: HTMLCanvasElement } | null = null;

  /** The place on the pouch of what is `m` units from the side the cut starts on. */
  const across = (m: number, dir: 1 | -1) => (dir > 0 ? m : PICTURE.width - m);

  /** Lays the canvas along the part of a slice that starts `long` units before its far end, and gives its width. */
  function lay(ctx: CanvasRenderingContext2D, c: Slice, long: number, dir: 1 | -1): number {
    // From its left end: the slice leans with the climb of the ribbon, and may be seen from behind.
    const back = dir > 0 ? long : 0;
    ctx.setTransform(
      c.along, dir * c.climb, 0, c.near,
      (-dir * (c.x + c.along * back) - CURL_BOX.left) * scale,
      ((CUT_Y * (1 - c.near)) / 2 - c.up - c.climb * back - CURL_BOX.top) * scale,
    );
    // A hair longer than its place: the next one covers the joint.
    return (long + 0.35) * scale;
  }
  const tall = CUT_Y * scale;
  const wash = (ctx: CanvasRenderingContext2D, c: Slice, w: number) => {
    if (Math.abs(c.light) < 0.05) return;
    ctx.globalAlpha = Math.abs(c.light);
    ctx.fillStyle = c.light > 0 ? "#fff" : ink;
    ctx.fillRect(0, 0, w, tall);
  };
  /* As long as the blade holds it, the curl keeps its shape, and only gets longer: its slices are worked out once, and
     the light on them is one picture, finely drawn. */
  const still = slicesOf(EDGE.to, 0, 3);
  const lit = canvasOf(CURL_BOX.width, CURL_BOX.height);
  {
    const ctx = lit.getContext("2d")!;
    for (const c of slicesOf(EDGE.to, 0, 1)) {
      const w = lay(ctx, c, c.long, 1);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillRect(0, 0, w, tall);
      ctx.globalCompositeOperation = "source-over";
      wash(ctx, c, w);
    }
  }
  let before = 0;

  function paintCurl({ p, dir, fly }: FoilState): void {
    const ctx = onCurl;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, curl.width, curl.height);
    if (p <= 0 || !bands) return;
    const tip = EDGE.from + (EDGE.to - EDGE.from) * p;
    // The eye does not see the grain of what moves fast.
    ctx.imageSmoothingEnabled = Math.abs(tip - before) < 0.6;
    before = tip;
    for (const c of fly > 0 ? slicesOf(tip, fly) : still) {
      if (c.s >= tip) continue;
      const long = Math.min(c.long, tip - c.s);
      const w = lay(ctx, c, long, dir);
      const from = across(tip - c.s - (dir > 0 ? long : 0), dir);
      ctx.globalAlpha = 1;
      if (fly > 0) ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(c.facing ? bands.front : bands.inside, from * scale, 0, w, tall, 0, 0, w, tall);
      if (fly > 0) {
        ctx.globalCompositeOperation = "source-atop";
        wash(ctx, c, w);
      }
    }
    if (fly > 0) return;
    ctx.setTransform(dir, 0, 0, 1, dir > 0 ? 0 : curl.width, 0);
    ctx.globalCompositeOperation = "source-atop";
    // Only where there is foil: it climbs as it gets longer.
    const top = Math.max(0, Math.floor((-Math.max(...still.map((c) => (c.s < tip ? c.up : 0))) - 4 - CURL_BOX.top) * scale));
    ctx.drawImage(lit, 0, top, lit.width, lit.height - top, 0, top, lit.width, lit.height - top);
  }

  function paintLip({ p, dir, open }: FoilState): void {
    const ctx = onLip;
    if (!bands) return;
    const tip = EDGE.from + (EDGE.to - EDGE.from) * p;
    const w = PICTURE.width;
    ctx.globalAlpha = 1;
    ctx.setTransform(scale, 0, 0, scale, 0, -LIP_BOX.top * scale);
    // Past the blade nothing has moved since the last frame.
    const end = p >= 1 ? w : p <= 0 ? w : Math.min(w, Math.ceil(tip / LIP_SLICE + 1) * LIP_SLICE);
    ctx.clearRect(dir > 0 ? 0 : w - end, LIP_BOX.top, end, LIP_BOX.height);
    const tall = LIP_BOX.top + LIP_BOX.height - CUT_Y;
    const edge: [number, number][] = [];
    for (let m = 0; m < end; m += LIP_SLICE) {
      const long = Math.min(LIP_SLICE, w - m);
      const a = dip(m, p, open);
      const b = dip(m + long, p, open);
      const x = dir > 0 ? m : w - m - long;
      const [l, r] = dir > 0 ? [a, b] : [b, a];
      // The foil leans out as it hangs: it is seen shorter, its foot does not move.
      const squeeze = (tall - (l + r) / 2) / tall;
      ctx.setTransform(1, (r - l) / long, 0, squeeze, x * scale, (CUT_Y + l - LIP_BOX.top) * scale);
      const over = Math.min(long + 0.3, w - x) * scale;
      ctx.drawImage(bands.lip, x * scale, 0, over, bands.lip.height, 0, 0, over, bands.lip.height);
      if (m + long > EDGE.from && m <= tip) edge.push([dir > 0 ? Math.max(m, EDGE.from) : w - Math.max(m, EDGE.from), a]);
    }
    if (p <= 0) return;
    // Its edge, which looks at the lights as it leans out, and its own thickness under it.
    edge.push([across(Math.min(tip, w), dir), 0]);
    ctx.setTransform(scale, 0, 0, scale, 0, -LIP_BOX.top * scale);
    for (const [down, thick, ink_, force] of [[1.7, 3, "#fff", 0.13], [0.85, 0.5, ink, 0.5], [0.3, 0.62, silver, 0.95]] as const) {
      ctx.beginPath();
      edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, CUT_Y + y + down) : ctx.moveTo(x, CUT_Y + y + down)));
      ctx.lineWidth = thick;
      ctx.strokeStyle = ink_;
      ctx.globalAlpha = force;
      ctx.stroke();
    }
  }

  /** What the lip was last painted for, and how many times it was asked for. */
  let shown = { p: -1, open: -1 };
  let asked = 0;

  return (state) => {
    if (!bands && front.naturalWidth && inside.naturalWidth) {
      bands = { front: band(front, 0, CUT_Y, true), inside: band(inside, 0, CUT_Y, true), lip: band(front, CUT_Y, LIP_BOX.height + 1) };
    }
    const { p, dir, open, fly } = state;
    // The lip moves by less than a pixel at a time: one frame in two is enough, unless it jumps or comes to rest; once
    // the strip is off, they take turns.
    const now = asked++ % 2 === 0 || open === 1 || Math.abs(p - shown.p) > 0.05 || Math.abs(open - shown.open) > 0.2;
    if (now) {
      paintLip(state);
      shown = { p, open };
    }
    if (!now || fly === 0 || fly === 1) paintCurl(state);
    const x = bladeAt(state) * unit;
    const gone = p <= 0 ? 0 : (dir > 0 ? x : x - width);
    hold.style.opacity = p < 1 ? "1" : "0";
    hold.style.transform = `translateX(${gone}px)`;
    held.style.transform = `translateX(${-gone}px)`;
    curl.style.transform = blade.style.transform = `translateX(${x}px)`;
    blade.style.opacity = p > 0.004 && p < 0.999 ? "1" : "0";
    mouth.style.transform = `scaleY(${(0.12 + 0.88 * open).toFixed(3)})`;
    slit.style.transformOrigin = `${((dir > 0 ? SLIT_EDGE : 1 - SLIT_EDGE) * 100).toFixed(1)}% 89.3%`;
    slit.style.transform = `scale(${Math.max(0.001, p).toFixed(3)}, ${(0.35 + 0.35 * p + 0.5 * fly).toFixed(3)})`;
  };
}
