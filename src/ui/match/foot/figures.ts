/**
 * The players on the pitch, some thirty pixels tall: drawn once each, in their club's kit and with the hair and skin of
 * their photo, as a strip of poses that the camera only has to copy.
 */
import type { CrestPattern } from "../../../club/crest";
import type { SideColours } from "../colours";

/** What a strip holds, in this order: eight steps of a run, then the poses. */
const RUN = 8;
export const POSES = { stand: RUN, kick: RUN + 1, cheer: RUN + 2, leap: RUN + 3, down: RUN + 4, dive: RUN + 5, bow: RUN + 6 } as const;
export const RUN_FRAMES = RUN;
export const FRAMES = RUN + 7;

/** Pixels a metre in the strip, and the box of a pose in metres, feet at its foot. */
const PPM = 44;
export const CELL = { width: 3, height: 2.5, ground: 0.15 } as const;
const [CW, CH] = [CELL.width * PPM, CELL.height * PPM];

export interface Kit { colours: Pick<SideColours, "main" | "trim">; pattern: CrestPattern }
export interface Look { skin: string; hair: string }
/** The boots and the shades, and the light. */
export interface Neutral { ink: string; ivory: string }

/** An angle for each joint, 0 hanging down and positive forwards, in radians. */
interface Pose {
  lean: number;
  /** Hip and knee, then shoulder and elbow: the far limb, then the near one. */
  legs: [[number, number], [number, number]];
  arms: [[number, number], [number, number]];
  lift?: number;
  /** The whole body turned: a dive, a player on the ground. */
  turn?: number;
}

function running(step: number): Pose {
  const a = (step / RUN) * Math.PI * 2;
  const leg = (p: number): [number, number] => [0.16 + 0.72 * Math.sin(p), 0.2 + 1.35 * Math.max(0, Math.cos(p + 0.25))];
  const arm = (p: number): [number, number] => [-0.12 - 0.78 * Math.sin(p), 1.45];
  return { lean: 0.17, legs: [leg(a), leg(a + Math.PI)], arms: [arm(a), arm(a + Math.PI)], lift: 0.05 * Math.abs(Math.cos(a)) };
}

const POSED: Record<keyof typeof POSES, Pose> = {
  stand: { lean: 0.06, legs: [[0.16, 0.1], [-0.12, 0.08]], arms: [[0.18, 0.4], [-0.14, 0.45]] },
  kick: { lean: -0.12, legs: [[-0.25, 0.3], [1.15, 0.12]], arms: [[1.1, 0.4], [-1, 0.5]] },
  cheer: { lean: -0.05, legs: [[0.3, 0.2], [-0.24, 0.3]], arms: [[2.55, 0.25], [2.9, 0.2]] },
  leap: { lean: -0.1, legs: [[0.5, 1.1], [-0.2, 1.2]], arms: [[2.4, 0.5], [3.05, 0.1]], lift: 0.42 },
  down: { lean: 0.3, legs: [[1.35, 0.5], [1.05, 1.3]], arms: [[-0.5, 0.2], [0.9, 0.9]], lift: -0.62 },
  dive: { lean: 0, legs: [[-0.1, 0.35], [0.12, 0.6]], arms: [[2.9, 0.1], [3.1, 0.05]], turn: 1.36 },
  bow: { lean: 0.42, legs: [[0.1, 0.12], [-0.12, 0.1]], arms: [[0.5, 0.2], [0.36, 0.25]] },
};

/** A strip of poses facing right. */
export function drawFigure(kit: Kit, look: Look, neutral: Neutral, keeper: boolean): HTMLCanvasElement {
  const strip = document.createElement("canvas");
  strip.width = FRAMES * CW;
  strip.height = CH;
  const g = strip.getContext("2d");
  if (!g) return strip;
  const poses = [...Array.from({ length: RUN }, (_, i) => running(i)), ...Object.keys(POSES).map((k) => POSED[k as keyof typeof POSES])];
  poses.forEach((pose, i) => {
    g.save();
    g.beginPath();
    g.rect(i * CW + 2, 0, CW - 4, CH);
    g.clip();
    g.translate((i + 0.5) * CW, CH - CELL.ground * PPM);
    g.scale(PPM, -PPM);
    body(g, pose, kit, look, neutral, keeper);
    g.restore();
  });
  return strip;
}

type P = [number, number];
const along = ([x, y]: P, angle: number, length: number): P => [x + Math.sin(angle) * length, y - Math.cos(angle) * length];

function body(g: CanvasRenderingContext2D, pose: Pose, kit: Kit, look: Look, n: Neutral, keeper: boolean): void {
  const { main, trim } = kit.colours;
  /** A limb, or a piece of one: thicker at one end than at the other, round at both. */
  const limb = (colour: string, a: P, b: P, wa: number, wb: number) => {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.fillStyle = shade ?? colour;
    g.beginPath();
    g.arc(a[0], a[1], wa, angle + Math.PI / 2, angle - Math.PI / 2);
    g.arc(b[0], b[1], wb, angle - Math.PI / 2, angle + Math.PI / 2);
    g.closePath();
    g.fill();
  };
  let shade: string | null = null;
  /** What is on the far side of the body is in its shade: drawn, then darkened by the same drawing in ink. */
  const far = (draw: () => void) => {
    draw();
    shade = n.ink;
    g.globalAlpha = 0.42;
    draw();
    g.globalAlpha = 1;
    shade = null;
  };

  if (pose.turn) {
    g.translate(-0.8, 0.42);
    g.rotate(-pose.turn);
  }
  const hip: P = [0, 0.96 + (pose.lift ?? 0)];
  const neck: P = along(hip, Math.PI - pose.lean, 0.54);
  const shoulder: P = along(hip, Math.PI - pose.lean, 0.47);

  const leg = ([thigh, knee]: [number, number]) => {
    const k = along(hip, thigh, 0.46);
    const f = along(k, thigh - knee, 0.43);
    limb(look.skin, hip, k, 0.095, 0.062);
    limb(main, along(k, thigh - knee, 0.09), f, 0.066, 0.042);
    limb(n.ink, f, along(f, thigh - knee + Math.PI / 2 - 0.12, 0.15), 0.046, 0.034);
    // The shorts, to the middle of the thigh.
    limb(trim, hip, along(hip, thigh, 0.27), 0.115, 0.105);
  };
  const arm = ([up, elbow]: [number, number]) => {
    const e = along(shoulder, up, 0.28);
    const hand = along(e, up + elbow, 0.26);
    limb(keeper ? main : look.skin, e, hand, 0.042, 0.032);
    limb(keeper ? main : look.skin, shoulder, e, 0.055, 0.042);
    limb(main, shoulder, along(shoulder, up, keeper ? 0.27 : 0.17), 0.075, keeper ? 0.05 : 0.068);
    if (keeper) limb(n.ivory, hand, along(hand, up + elbow, 0.05), 0.05, 0.045);
  };

  far(() => arm(pose.arms[0]));
  far(() => leg(pose.legs[0]));
  leg(pose.legs[1]);
  // The shirt, with its pattern, under the floodlights: light on the shoulders, shade in the back and at the waist.
  g.save();
  g.translate(hip[0], hip[1]);
  g.rotate(-pose.lean);
  g.beginPath();
  g.moveTo(-0.115, -0.05);
  g.quadraticCurveTo(-0.12, 0.2, -0.165, 0.42);
  g.quadraticCurveTo(-0.13, 0.54, 0, 0.55);
  g.quadraticCurveTo(0.12, 0.54, 0.15, 0.42);
  g.quadraticCurveTo(0.13, 0.2, 0.115, -0.05);
  g.closePath();
  g.fillStyle = main;
  g.fill();
  g.clip();
  if (!keeper) pattern(g, kit);
  const light = g.createLinearGradient(-0.12, 0, 0.1, 0.56);
  light.addColorStop(0, n.ink);
  light.addColorStop(0.6, "transparent");
  light.addColorStop(1, n.ivory);
  g.globalAlpha = 0.42;
  g.fillStyle = light;
  g.fillRect(-0.3, -0.1, 0.6, 0.8);
  g.restore();

  // Neck, head, hair.
  const head: P = [neck[0] + Math.sin(pose.lean) * 0.15 + 0.015, neck[1] + 0.165];
  limb(look.skin, neck, head, 0.05, 0.05);
  g.fillStyle = look.skin;
  g.beginPath();
  g.ellipse(head[0], head[1], 0.092, 0.118, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = look.hair;
  g.beginPath();
  g.ellipse(head[0] - 0.012, head[1] + 0.026, 0.103, 0.106, 0, 0.14 * Math.PI, 1.26 * Math.PI);
  g.closePath();
  g.fill();
  arm(pose.arms[1]);
}

/** Where the floodlights of the two stands throw the shadows: along the pitch and down it, for a metre of height. */
const LIGHTS = [[0.95, 0.2, 0.3], [-0.8, 0.26, 0.2], [0.35, -0.3, 0.12]] as const;
/** The box of a shadow in metres, the feet at its middle. */
export const SHADOW = { width: 5.8, height: 1.7 } as const;
/** Fewer pixels a metre than the players: the edge of a shadow is soft. */
const SHADOW_PPM = 24;

/**
 * The shadows of a night match, pose by pose: one a floodlight, each the shape of the player lying on the grass, and the
 * dark under his feet. One strip for a player who faces left, one for a player who faces right: the lights do not turn.
 */
export function drawShadows(ink: string): [left: HTMLCanvasElement, right: HTMLCanvasElement] {
  const kit = { colours: { main: ink, trim: ink }, pattern: "uni" } as const;
  const shape = drawFigure(kit, { skin: ink, hair: ink }, { ink, ivory: ink }, false);
  const cast = (facing: 1 | -1) => {
    const strip = document.createElement("canvas");
    const [w, h] = [Math.round(SHADOW.width * SHADOW_PPM), Math.round(SHADOW.height * SHADOW_PPM)];
    strip.width = FRAMES * w;
    strip.height = h;
    const g = strip.getContext("2d");
    if (!g) return strip;
    g.fillStyle = ink;
    for (let i = 0; i < FRAMES; i++) {
      g.save();
      g.beginPath();
      g.rect(i * w, 0, w, h);
      g.clip();
      g.translate((i + 0.5) * w, h / 2);
      g.scale(SHADOW_PPM, SHADOW_PPM);
      for (const [x, y, alpha] of LIGHTS) {
        g.save();
        g.globalAlpha = alpha;
        // Up the player is along the light on the ground.
        g.transform(facing, 0, -x, -y, 0, 0);
        g.drawImage(shape, i * CW, 0, CW, CH, -CELL.width / 2, CELL.ground - CELL.height, CELL.width, CELL.height);
        g.restore();
      }
      g.globalAlpha = 0.34;
      g.beginPath();
      g.ellipse(0, 0, 0.31, 0.12, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    return strip;
  };
  return [cast(-1), cast(1)];
}

/** The pattern of the crest, on the shirt. */
function pattern(g: CanvasRenderingContext2D, { colours, pattern: kind }: Kit): void {
  g.fillStyle = colours.trim;
  if (kind === "rayures" || kind === "tierce") {
    for (const x of kind === "rayures" ? [-0.155, -0.035, 0.085] : [-0.04]) g.fillRect(x, -0.1, 0.06, 0.8);
  } else if (kind === "bande") {
    g.fillRect(-0.3, 0.2, 0.6, 0.13);
  } else if (kind === "chevron") {
    g.fillRect(-0.3, 0.38, 0.6, 0.3);
  } else if (kind === "quartiers") {
    g.fillRect(0, -0.1, 0.3, 0.8);
  }
}

/**
 * The colours of a player's head on his photo. Each is null when the reading is not sure: a neutral tone is better than
 * a wrong one.
 */
export function lookOf(photo: HTMLImageElement): { skin: string | null; hair: string | null } {
  const unsure = { skin: null, hair: null };
  const h = 120;
  const w = Math.max(1, Math.round((h * photo.naturalWidth) / Math.max(1, photo.naturalHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return unsure;
  g.drawImage(photo, 0, 0, w, h);
  return readLook(g.getImageData(0, 0, w, h));
}

type Rgb = [number, number, number];
const luma = ([r, g, b]: Rgb) => (0.3 * r + 0.59 * g + 0.11 * b) / 255;
/** Hue in degrees and saturation of a colour. */
function hueOf([r, g, b]: Rgb): { hue: number; sat: number } {
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  const d = hi - lo;
  if (d === 0) return { hue: 0, sat: 0 };
  const hue = hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { hue: (hue * 60 + 360) % 360, sat: d / hi };
}

/** The same, on the pixels: a portrait cut out from its background, head at the top. */
export function readLook({ data, width: w, height: h }: Pick<ImageData, "data" | "width" | "height">): { skin: string | null; hair: string | null } {
  const unsure = { skin: null, hair: null };
  const row = (y: number): [number, number] | null => {
    let [from, to] = [-1, -1];
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3]! <= 200) continue;
      if (from < 0) from = x;
      to = x;
    }
    return to - from > 4 ? [from, to] : null;
  };
  let top = 0;
  while (top < h / 2 && !row(top)) top++;
  // The width of the head at the height of the brow; shoulders or a hand up there are not a head.
  const brow = row(top + Math.round(h * 0.11));
  if (!brow) return unsure;
  const wide = brow[1] - brow[0];
  if (wide < h * 0.1 || wide > h * 0.34) return unsure;
  const middle = (brow[0] + brow[1]) / 2;

  /** The pixels of a part of the head, from the darkest to the lightest; heights are in widths of the head. */
  const part = (from: number, to: number, half: number): Rgb[] => {
    const at: Rgb[] = [];
    for (let y = Math.round(top + from * wide); y <= top + to * wide && y < h; y++) {
      for (let x = Math.round(middle - half * wide); x <= middle + half * wide; x++) {
        const i = (y * w + x) * 4;
        if (x >= 0 && x < w && data[i + 3]! > 200) at.push([data[i]!, data[i + 1]!, data[i + 2]!]);
      }
    }
    return at.sort((a, b) => luma(a) - luma(b));
  };
  const mean = (pixels: Rgb[]): Rgb => [0, 1, 2].map((c) => pixels.reduce((sum, p) => sum + p[c]!, 0) / pixels.length) as Rgb;
  const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;

  // Nose and cheeks, without the eyes, the beard and what shines.
  const face = part(0.62, 1.05, 0.28);
  const kept = face.slice(Math.floor(face.length * 0.45), Math.floor(face.length * 0.85));
  if (kept.length < 12) return unsure;
  const skin = mean(kept);
  const { hue, sat } = hueOf(skin);
  const even = luma(kept.at(-1)!) - luma(kept[0]!) < 0.2;
  const sure = even && (hue <= 42 || hue >= 350) && sat > 0.1 && sat < 0.72 && luma(skin) > 0.1 && luma(skin) < 0.92;

  const crown = part(0.05, 0.24, 0.24);
  const locks = crown.slice(Math.floor(crown.length * 0.2), Math.floor(crown.length * 0.7));
  if (locks.length < 6) return { skin: sure ? css(skin) : null, hair: null };
  const hair = mean(locks);
  const tone = hueOf(hair);
  // A cap or a headband is no hair: too bright a colour, or none that hair has.
  // Pale pixels among dark ones are the edge of the cut-out, or a light behind: no colour of hair either.
  const plain = luma(locks.at(-1)!) - luma(locks[0]!) < 0.3;
  const natural = plain && (tone.sat < 0.22 || ((tone.hue <= 52 || tone.hue >= 340) && tone.sat < 0.78));
  return { skin: sure ? css(skin) : null, hair: natural ? css(hair) : null };
}
