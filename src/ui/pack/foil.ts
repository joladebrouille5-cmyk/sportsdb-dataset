/**
 * The foil of a pack as it is cut open: how the cut follows the finger, how the strip curls away, how the mouth opens.
 * Pure, in the units the packs are drawn in (scripts/packs/pouch.py, margin included); cutter.ts paints it.
 */

/** The picture of a pack, and what the cut goes by in it: its height, and the two edges of the pouch. */
export const PICTURE = { width: 106, height: 154 };
export const CUT_Y = 17.5;
export const EDGE = { from: 3.4, to: 102.6 };

/** Seconds the whole cut takes by itself. */
export const CUT_FOR = 1;
/** Cut this far, it ends by itself. */
export const OPEN_AT = 0.66;

/** How far the pouch is cut, from 0 to 1, and the way it goes: from the left (1), from the right (−1), not yet (0). */
export interface Cut { p: number; dir: 1 | -1 | 0 }
interface Point { x: number; y: number }

/** A finger has to go this far, in CSS pixels, before it cuts: under it, it is a touch. */
export const SLOP = 9;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Where a finger that went from `from` to `to` leads the cut; null when it is not cutting: a touch, a finger that goes
 * down, or one that comes from the side the cut has not reached.
 */
export function follow(cut: Cut, from: Point, to: Point, pack: { left: number; width: number }): Cut | null {
  const dx = to.x - from.x;
  if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(to.y - from.y)) return null;
  const dir = dx > 0 ? 1 : -1;
  if (cut.dir !== 0 && cut.dir !== dir) return null;
  const across = (((to.x - pack.left) / pack.width) * PICTURE.width - EDGE.from) / (EDGE.to - EDGE.from);
  return { p: Math.max(cut.p, clamp(dir > 0 ? across : 1 - across)), dir };
}

/** The cut by itself starts and ends gently: how far it is after `t` seconds, and when it is at `p`. */
export const progressAt = (t: number): number => (1 - Math.cos(Math.PI * clamp(t / CUT_FOR))) / 2;
export const timeOf = (p: number): number => (Math.acos(1 - 2 * clamp(p)) / Math.PI) * CUT_FOR;

/** A point of the strip already cut, `s` along it from the tip of the cut: how far back, up and towards the eye. */
export interface Node { s: number; x: number; up: number; z: number; angle: number }

const STEP = 2;
const smooth = (hi: number, v: number) => {
  const t = clamp(v / hi);
  return t * t * (3 - 2 * t);
};

/**
 * The strip behind the tip: foil keeps the bend of the blade, so it rolls towards the eye, and climbs as it rolls like
 * a ringlet. `fly`, from 0 to 1, winds it tighter once it is off. Its points are `piece` units apart along it.
 */
export function ribbon(length: number, fly: number, piece = STEP): Node[] {
  const radius = 14.5 - 4 * fly;
  const climb = 0.36 + 0.1 * fly;
  const nodes: Node[] = [{ s: 0, x: 0, up: 0, z: 0, angle: 0.12 }];
  for (let s = 0; s < length - 1e-6; ) {
    const step = Math.min(piece, length - s);
    const { x, up, z, angle } = nodes[nodes.length - 1]!;
    const middle = angle + (step / 2 / radius) * smooth(16, s + step / 2);
    s += step;
    nodes.push({
      s,
      x: x + Math.cos(middle) * step,
      up: up + climb * smooth(26, s) * step,
      z: z + Math.sin(middle) * step,
      angle: angle + (step / radius) * smooth(16, s),
    });
  }
  return nodes;
}

/** How far the front lip hangs at `x` along the pouch, measured from the side the cut started on: closed at both ends. */
export function dip(x: number, p: number, open: number): number {
  const length = (EDGE.to - EDGE.from) * p;
  const u = length > 0 ? (x - EDGE.from) / length : 0;
  if (u <= 0 || u >= 1) return 0;
  return 6.4 * open * Math.min(1, length / 60) * Math.sin(Math.PI * u) ** 0.8;
}
