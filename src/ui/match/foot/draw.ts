/** Shows the state of the director through the lens: stand, boards, chalk, goals, players and ball, on one canvas. */
import type { SideColours } from "../colours";
import type { Director, Figure } from "./director";
import { CELL, FRAMES, POSES, RUN_FRAMES, SHADOW } from "./figures";
import { BOARDS, GOAL, LENGTH, project, WIDTH, type Lens } from "./field";

/** How much larger than life the players are drawn: they are followed by eye on a phone. */
const LIFE = 1.36;
const MIDDLE = WIDTH / 2;

export interface Paint {
  ink: string;
  ivory: string;
  /** The face of the type on the boards and the name tags. */
  display: string;
  text: string;
  sides: [SideColours, SideColours];
}
export interface Scene {
  /** The strip of poses of each player, by team and card. */
  strips: Map<string, HTMLCanvasElement>;
  boards: HTMLCanvasElement;
  /** The shadows of a player, pose by pose: facing left, then right. */
  shadows: [HTMLCanvasElement, HTMLCanvasElement];
  /** What the boards show for a goal of the player's club, and its side. */
  goal: HTMLCanvasElement;
  us: 0 | 1;
  /** Motion is reduced: nothing flashes. */
  still: boolean;
  /** The name on the tag of each player. */
  names: Map<string, string>;
}

export interface Flash { x: number; y: number; age: number; life: number; size: number }

/** The phones and the photographers of the stand: a flash now and then, many for a goal. `top` is where the stand ends. */
export function drawFlashes(
  g: CanvasRenderingContext2D, flashes: Flash[], { width, top, ms, busy }: { width: number; top: number; ms: number; busy: boolean }, paint: Pick<Paint, "ivory">,
): void {
  // Decoration only: nothing of the match depends on it.
  const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
  if (Math.random() < (ms / 1000) * (busy ? 26 : 2.4)) {
    flashes.push({ x: rand(0, width), y: rand(0.42, 0.97), age: 0, life: rand(130, 260), size: rand(0.8, 2.1) });
  }
  g.fillStyle = paint.ivory;
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i]!;
    f.age += ms;
    if (f.age > f.life) {
      flashes.splice(i, 1);
      continue;
    }
    g.globalAlpha = Math.sin((f.age / f.life) * Math.PI);
    g.beginPath();
    g.arc(f.x, f.y * top, f.size, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

export const key = (f: Pick<Figure, "id" | "who">): string => `${f.who.side}:${f.id}`;

/** The pixels of a metre on the boards' strip. */
const BOARD_PPM = 20;
/** The boards run past the corners. */
const BOARD_FROM = -34;
const BOARD_LENGTH = LENGTH + 68;

/** A row of LED boards, each word on its own panel. */
export function boardStrip(words: { text: string; back: string; ink: string }[], paint: Pick<Paint, "display" | "ink">): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = BOARD_LENGTH * BOARD_PPM;
  canvas.height = BOARDS.height * BOARD_PPM;
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const h = canvas.height;
  g.font = `800 ${h * 0.7}px ${paint.display}`;
  g.textBaseline = "middle";
  g.textAlign = "center";
  let x = 0;
  for (let i = 0; x < canvas.width; i++) {
    const { text, back, ink } = words[i % words.length]!;
    const w = Math.max(g.measureText(text).width + h * 1.2, h * 5);
    g.fillStyle = back;
    g.fillRect(x, 0, w, h);
    g.fillStyle = ink;
    g.fillText(text, x + w / 2, h * 0.54);
    g.fillStyle = paint.ink;
    g.fillRect(x + w - 3, 0, 3, h);
    x += w;
  }
  // The rows of diodes.
  g.fillStyle = paint.ink;
  g.globalAlpha = 0.16;
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, canvas.width, 1.4);
  return canvas;
}

type Chalk = [x: number, y: number][];
/** The lines of a real pitch: 105 × 68, areas of 16.5 and 5.5 m, spots at 11 m, circle of 9.15 m. */
const CHALK: Chalk[] = (() => {
  const arc = (cx: number, cy: number, r: number, from: number, to: number): Chalk =>
    Array.from({ length: 25 }, (_, i) => {
      const a = from + ((to - from) * i) / 24;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });
  const lines: Chalk[] = [
    [[0, 0], [LENGTH, 0], [LENGTH, WIDTH], [0, WIDTH], [0, 0]],
    [[LENGTH / 2, 0], [LENGTH / 2, WIDTH]],
    arc(LENGTH / 2, MIDDLE, 9.15, 0, Math.PI * 2),
  ];
  const cut = Math.acos(5.5 / 9.15);
  for (const [goal, inwards] of [[0, 1], [LENGTH, -1]] as const) {
    for (const [deep, half] of [[16.5, 20.15], [5.5, 9.16]] as const) {
      const x = goal + inwards * deep;
      lines.push([[goal, MIDDLE - half], [x, MIDDLE - half], [x, MIDDLE + half], [goal, MIDDLE + half]]);
    }
    const facing = inwards === 1 ? 0 : Math.PI;
    lines.push(arc(goal + inwards * 11, MIDDLE, 9.15, facing - cut, facing + cut));
  }
  lines.push(arc(0, 0, 1, 0, Math.PI / 2), arc(LENGTH, 0, 1, Math.PI / 2, Math.PI));
  lines.push(arc(LENGTH, WIDTH, 1, Math.PI, Math.PI * 1.5), arc(0, WIDTH, 1, Math.PI * 1.5, Math.PI * 2));
  return lines;
})();
const SPOTS = [[11, MIDDLE], [LENGTH / 2, MIDDLE], [LENGTH - 11, MIDDLE]] as const;

export function drawMatch(g: CanvasRenderingContext2D, l: Lens, width: number, d: Director, scene: Scene, paint: Paint): void {
  drawBoards(g, l, width, d, scene);

  // Chalk: as wide as it is on grass, never thinner than a hair.
  g.strokeStyle = paint.ivory;
  g.lineJoin = "round";
  g.lineCap = "butt";
  g.globalAlpha = 0.62;
  const mid = project(l, l.x, MIDDLE).k;
  g.lineWidth = Math.max(1, mid * 0.17);
  g.beginPath();
  for (const line of CHALK) {
    const points = line.map(([x, y]) => project(l, x, y));
    if (points.every((p) => p.x < 0) || points.every((p) => p.x > width)) continue;
    points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  }
  g.stroke();
  g.fillStyle = paint.ivory;
  for (const [x, y] of SPOTS) {
    const p = project(l, x, y);
    g.beginPath();
    g.ellipse(p.x, p.y, p.k * 0.26, p.k * 0.16, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  /** Only what the camera sees is drawn: a player's shadow reaches some four metres. */
  const seen = (x: number, y: number, room: number) => {
    const p = project(l, x, y);
    return p.x > -room * p.k && p.x < width + room * p.k;
  };
  const goals = ([0, 1] as const).filter((end) => seen(sideOf(end).line, MIDDLE, GOAL.half + GOAL.depth));
  for (const end of goals) drawNet(g, l, end, d.net(end), paint);

  // What stands on the grass, from the far side to the near one.
  const figures = d.figures.filter((f) => f.shown > 0 && seen(f.x, f.y, 4)).sort((a, b) => a.y - b.y);
  for (const f of figures) drawShadow(g, l, f, scene);
  const { ball } = d;
  let shownBall = false;
  for (const f of figures) {
    if (!shownBall && f.y > ball.y) {
      drawBall(g, l, d, paint);
      shownBall = true;
    }
    drawPlayer(g, l, f, scene);
  }
  if (!shownBall) drawBall(g, l, d, paint);
  for (const end of goals) drawPosts(g, l, end, paint);
  drawTag(g, l, width, d, scene, paint);
}

/** The boards say « BUT » for the player's club only, and flash unless motion is reduced. */
function boardsFor({ goal, boards, us, still }: Scene, joy: Director["joy"]): HTMLCanvasElement {
  if (joy?.side !== us) return boards;
  return still || Math.floor(joy.since / 260) % 2 === 0 ? goal : boards;
}

function drawBoards(g: CanvasRenderingContext2D, l: Lens, width: number, d: Director, scene: Scene): void {
  const left = project(l, BOARD_FROM, BOARDS.y);
  const top = project(l, BOARD_FROM, BOARDS.y, BOARDS.height);
  const strip = boardsFor(scene, d.joy);
  const scale = BOARD_PPM / left.k;
  const from = Math.max(0, -left.x);
  const w = Math.min(width, BOARD_LENGTH * left.k - from);
  if (w > 0) g.drawImage(strip, from * scale, 0, w * scale, strip.height, Math.max(0, left.x), top.y, w, left.y - top.y);
}

/** The pose of a player at this moment, in the strips. */
function frameOf(f: Figure): number {
  if (f.gesture) return POSES[f.gesture];
  return Math.hypot(f.vx, f.vy) > 1.3 ? Math.floor(f.stride * RUN_FRAMES) % RUN_FRAMES : POSES.stand;
}

function drawPlayer(g: CanvasRenderingContext2D, l: Lens, f: Figure, scene: Scene): void {
  const strip = scene.strips.get(key(f));
  if (!strip) return;
  const p = project(l, f.x, f.y);
  g.save();
  g.globalAlpha = f.shown;
  g.translate(p.x, p.y);
  g.scale(f.facing, 1);
  pose(g, strip, frameOf(f), p.k * LIFE);
  g.restore();
}

/** One pose of a strip with its feet at the origin, `k` pixels a metre. */
function pose(g: CanvasRenderingContext2D, strip: HTMLCanvasElement, frame: number, k: number): void {
  const ch = strip.height;
  const cw = ch * (CELL.width / CELL.height);
  g.drawImage(strip, frame * cw, 0, cw, ch, (-CELL.width / 2) * k, (CELL.ground - CELL.height) * k, CELL.width * k, CELL.height * k);
}

function drawShadow(g: CanvasRenderingContext2D, l: Lens, f: Figure, scene: Scene): void {
  const p = project(l, f.x, f.y);
  const strip = scene.shadows[f.facing < 0 ? 0 : 1];
  const [w, h] = [strip.width / FRAMES, strip.height];
  const [sw, sh] = [SHADOW.width * LIFE * p.k, SHADOW.height * LIFE * p.k];
  g.globalAlpha = f.shown;
  g.drawImage(strip, frameOf(f) * w, 0, w, h, p.x - sw / 2, p.y - sh / 2, sw, sh);
  g.globalAlpha = 1;
}

function drawBall(g: CanvasRenderingContext2D, l: Lens, d: Director, paint: Paint): void {
  const { x, y, z } = d.ball;
  const ground = project(l, x, y);
  const p = project(l, x, y, z);
  const r = Math.max(2.3, p.k * 0.27);
  g.fillStyle = paint.ink;
  g.globalAlpha = 0.5 / (1 + z * 0.25);
  g.beginPath();
  g.ellipse(ground.x + z * p.k * 0.2, ground.y, r * (1 + z * 0.12), r * 0.42, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = paint.ivory;
  g.beginPath();
  g.arc(p.x, p.y - r * 0.8, r, 0, Math.PI * 2);
  g.fill();
  // Its shaded side.
  g.globalAlpha = 0.35;
  g.fillStyle = paint.ink;
  g.beginPath();
  g.arc(p.x, p.y - r * 0.8, r, 0.1 * Math.PI, 0.9 * Math.PI);
  g.fill();
  g.globalAlpha = 1;
}

const sideOf = (end: 0 | 1) => (end === 1 ? { line: LENGTH, out: 1 } : { line: 0, out: -1 });

/** The net of a goal; `push` bulges it where the ball has gone in. */
function drawNet(g: CanvasRenderingContext2D, l: Lens, end: 0 | 1, push: number, paint: Paint): void {
  const { line, out } = sideOf(end);
  const { half, height, depth } = GOAL;
  const at = (back: number, y: number, z: number) => project(l, line + out * back, y, z);
  const rows = 6;
  const cols = 9;
  // The back of the net leans, and swells when the ball hits it.
  const swell = (y: number, z: number) =>
    push * 1.7 * Math.exp(-(((y - MIDDLE) / 3.6) ** 2)) * Math.sin(Math.PI * Math.min(1, (z + 0.6) / (height + 0.4)));
  const deep = (z: number) => depth * (1 - 0.42 * (z / height));
  g.strokeStyle = paint.ivory;
  g.lineWidth = Math.max(0.5, at(0, MIDDLE, 0).k * 0.045);
  g.globalAlpha = 0.42;
  g.beginPath();
  const run = (points: { x: number; y: number }[]) => points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  const heights = Array.from({ length: rows + 1 }, (_, i) => (i / rows) * height);
  const across = Array.from({ length: cols + 1 }, (_, i) => MIDDLE - half + (i / cols) * 2 * half);
  for (const z of heights) run(across.map((y) => at(deep(z) + swell(y, z), y, z)));
  for (const y of across) run(heights.map((z) => at(deep(z) + swell(y, z), y, z)));
  // Its two sides and its roof.
  for (const y of [MIDDLE - half, MIDDLE + half]) {
    for (const z of heights) run([at(0, y, z), at(deep(z), y, z)]);
    for (const k of [0.33, 0.66]) run([at(depth * k, y, 0), at(deep(height) * k, y, height)]);
  }
  for (const y of across) run([at(0, y, height), at(deep(height), y, height)]);
  g.stroke();
  g.globalAlpha = 1;
}

function drawPosts(g: CanvasRenderingContext2D, l: Lens, end: 0 | 1, paint: Paint): void {
  const { line } = sideOf(end);
  const { half, height } = GOAL;
  const corners = [
    project(l, line, MIDDLE - half), project(l, line, MIDDLE - half, height), project(l, line, MIDDLE + half, height), project(l, line, MIDDLE + half),
  ];
  g.strokeStyle = paint.ivory;
  g.lineWidth = Math.max(1.6, corners[3]!.k * 0.24);
  g.lineCap = "round";
  g.beginPath();
  corners.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.stroke();
}

/** The name of the player on the ball, as television writes it. */
function drawTag(g: CanvasRenderingContext2D, l: Lens, width: number, d: Director, scene: Scene, paint: Paint): void {
  const holder = d.joy ? null : d.holder;
  const name = holder && scene.names.get(key(holder));
  if (!holder || !name || !d.ball.held) return;
  const p = project(l, holder.x, holder.y, 2.05 * LIFE);
  g.font = `700 11.5px ${paint.text}`;
  const w = g.measureText(name).width + 12;
  const x = Math.min(width - w - 4, Math.max(4, p.x - w / 2));
  const y = p.y - 18;
  g.fillStyle = paint.ink;
  g.globalAlpha = 0.78;
  g.fillRect(x, y, w, 16);
  g.globalAlpha = 1;
  g.fillStyle = paint.sides[holder.who.side].main;
  g.fillRect(x, y + 16, w, 2.5);
  g.fillStyle = paint.ivory;
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.fillText(name, x + 6, y + 8.5);
}
