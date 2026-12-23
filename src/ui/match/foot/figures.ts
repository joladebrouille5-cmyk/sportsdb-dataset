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
const FRAMES = RUN + 7;

/** Pixels a metre in the strip, and the box of a pose in metres, feet at its foot. */
const PPM = 50;
export const CELL = { width: 2.5, height: 2.4, ground: 0.15 } as const;
const [CW, CH] = [CELL.width * PPM, CELL.height * PPM];

export interface Kit { colours: Pick<SideColours, "main" | "trim">; pattern: CrestPattern }
export interface Look { skin: string; hair: string }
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
  const leg = (p: number): [number, number] => [0.18 + 0.82 * Math.sin(p), 0.22 + 1.25 * Math.max(0, Math.cos(p + 0.25))];
  const arm = (p: number): [number, number] => [-0.1 - 0.85 * Math.sin(p), 1.35];
  return { lean: 0.2, legs: [leg(a), leg(a + Math.PI)], arms: [arm(a), arm(a + Math.PI)], lift: 0.05 * Math.abs(Math.cos(a)) };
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
    g.rect(i * CW, 0, CW, CH);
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
  g.lineCap = "round";
  g.lineJoin = "round";
  const line = (colour: string, width: number, ...pts: P[]) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  let shade: string | null = null;
  const ink = (colour: string) => shade ?? colour;
  /** What is on the far side of the body is in its shade: drawn, then darkened by the same drawing in ink. */
  const far = (draw: () => void) => {
    draw();
    shade = n.ink;
    g.globalAlpha = 0.34;
    draw();
    g.globalAlpha = 1;
    shade = null;
  };

  if (pose.turn) {
    g.translate(-0.55, 0.42);
    g.rotate(-pose.turn);
  }
  const hip: P = [0, 0.94 + (pose.lift ?? 0)];
  const neck: P = [hip[0] + Math.sin(pose.lean) * 0.56, hip[1] + Math.cos(pose.lean) * 0.56];
  const shoulder: P = [neck[0] - Math.sin(pose.lean) * 0.07, neck[1] - 0.07];

  const leg = ([thigh, knee]: [number, number]) => {
    const k = along(hip, thigh, 0.44);
    const f = along(k, thigh - knee, 0.42);
    line(ink(look.skin), 0.15, hip, k);
    line(ink(main), 0.13, along(k, thigh - knee, 0.1), f);
    line(ink(trim), 0.14, along(k, thigh - knee, 0.09), along(k, thigh - knee, 0.13));
    const toe = along(f, thigh - knee + Math.PI / 2 - 0.1, 0.17);
    line(ink(n.ink), 0.11, f, toe);
    // The shorts, to the middle of the thigh.
    line(ink(trim), 0.23, hip, along(hip, thigh, 0.24));
  };
  const arm = ([up, elbow]: [number, number]) => {
    const e = along(shoulder, up, 0.29);
    const hand = along(e, up + elbow, 0.27);
    line(ink(keeper ? main : look.skin), 0.095, e, hand);
    line(ink(main), 0.14, shoulder, along(shoulder, up, keeper ? 0.29 : 0.19));
    if (keeper) line(ink(n.ivory), 0.15, along(e, up + elbow, 0.24), hand);
  };

  far(() => arm(pose.arms[0]));
  far(() => leg(pose.legs[0]));
  leg(pose.legs[1]);
  // The shirt, with its pattern, lit from the left.
  g.save();
  const [cos, sin] = [Math.cos(pose.lean), Math.sin(pose.lean)];
  g.transform(cos, -sin, sin, cos, hip[0], hip[1]);
  g.beginPath();
  g.moveTo(-0.15, -0.06);
  g.lineTo(-0.19, 0.5);
  g.quadraticCurveTo(0, 0.62, 0.17, 0.5);
  g.lineTo(0.15, -0.06);
  g.closePath();
  g.fillStyle = main;
  g.fill();
  g.clip();
  if (!keeper) pattern(g, kit);
  const light = g.createLinearGradient(-0.2, 0, 0.2, 0);
  light.addColorStop(0, n.ivory);
  light.addColorStop(0.45, "transparent");
  light.addColorStop(1, n.ink);
  g.globalAlpha = 0.34;
  g.fillStyle = light;
  g.fillRect(-0.3, -0.1, 0.6, 0.8);
  g.restore();

  // Neck, head, hair.
  const head: P = [neck[0] + Math.sin(pose.lean) * 0.2 + 0.02, neck[1] + 0.2];
  line(look.skin, 0.11, neck, head);
  g.fillStyle = look.skin;
  g.beginPath();
  g.ellipse(head[0], head[1], 0.125, 0.15, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = look.hair;
  g.beginPath();
  g.ellipse(head[0] - 0.015, head[1] + 0.035, 0.14, 0.135, 0, 0.12 * Math.PI, 1.28 * Math.PI);
  g.closePath();
  g.fill();
  arm(pose.arms[1]);
}

/** The pattern of the crest, on the shirt. */
function pattern(g: CanvasRenderingContext2D, { colours, pattern: kind }: Kit): void {
  g.fillStyle = colours.trim;
  if (kind === "rayures" || kind === "tierce") {
    for (const x of kind === "rayures" ? [-0.16, -0.02, 0.12] : [-0.045]) g.fillRect(x, -0.1, 0.075, 0.8);
  } else if (kind === "bande") {
    g.fillRect(-0.3, 0.2, 0.6, 0.13);
  } else if (kind === "chevron") {
    g.fillRect(-0.3, 0.38, 0.6, 0.3);
  } else if (kind === "quartiers") {
    g.fillRect(0, -0.1, 0.3, 0.8);
  }
}

/** The colours of a player's head on his photo, or null when they are not where a portrait has them. */
export function lookOf(photo: HTMLImageElement): Look | null {
  const h = 72;
  const w = Math.max(1, Math.round((h * photo.naturalWidth) / Math.max(1, photo.naturalHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(photo, 0, 0, w, h);
  const { data } = g.getImageData(0, 0, w, h);
  const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3]! > 200;
  const span = (y: number): [number, number] | null => {
    const xs = Array.from({ length: w }, (_, x) => x).filter((x) => solid(x, y));
    return xs.length ? [xs[0]!, xs.at(-1)!] : null;
  };
  const top = Array.from({ length: h }, (_, y) => y).find((y) => (span(y)?.[1] ?? 0) - (span(y)?.[0] ?? 0) > 3);
  if (top === undefined || top > h / 2) return null;
  const head = span(top + 9);
  if (!head) return null;
  const wide = head[1] - head[0];
  const middle = Math.round((head[0] + head[1]) / 2);
  const colour = (y: number, spreadX: number): string => {
    const at: number[][] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let x = middle - spreadX; x <= middle + spreadX; x++) {
        const i = ((top + y + dy) * w + x) * 4;
        if (x >= 0 && x < w && data[i + 3]! > 200) at.push([data[i]!, data[i + 1]!, data[i + 2]!]);
      }
    }
    if (at.length === 0) return "";
    const mid = [0, 1, 2].map((c) => at.map((p) => p[c]!).sort((a, b) => a - b)[at.length >> 1]!);
    return `rgb(${mid.join(" ")})`;
  };
  const skin = colour(Math.round(wide * 0.78), 2);
  const hair = colour(2, 2);
  return skin && hair ? { skin, hair } : null;
}
