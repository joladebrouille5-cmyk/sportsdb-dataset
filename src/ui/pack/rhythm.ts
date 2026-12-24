/**
 * When each thing happens in an opening, in seconds from the touch at normal speed. Pure: the timeline (timeline.ts) plays
 * these times, and the tests hold them to the limits of the game: 7 s for a pack of Bronze and Argent, 16 s otherwise,
 * 20 s for the sixteen cards of the welcome pack.
 */
import type { OpeningPlan } from "../../economy/opening";
import { CUT_FOR } from "./foil";

/** Before an Élite turns over, nothing moves. An Or has no such beat: the player learns what the silence means. */
export const HUSH = 0.5;
const LONGEST = { plain: 7, hero: 16, many: 20 };
/** From this many cards on, they come faster and faster. */
const MANY = 9;

/** The pack stops floating and lies flat in the hand before the blade bites. */
export const GRAB = 0.16;
/** The strip flies off, and the open pouch goes down to leave the light to what comes out of it. */
const OPEN = 0.6;

/** One card: how long it has, by rarity how long the light in the mouth comes before it, and how long it takes to rise. */
const CARD = 0.8;
const GLOW = [0, 0.13, 0.22, 0.27] as const;
/** The card before gets out of the way first. */
const PASS = 0.09;
const RISE = 0.42;
/** An Or or an Élite that is not the best card turns over as it arrives, and is looked at. */
const STAR = 0.5;
/** It starts to turn before it is quite there: one movement, not two. */
const EARLY = 0.12;
/** The last card of a pack without Or stays a little longer. */
const LAST_LOOK = 0.5;
/** Many cards: what is left of their time at the fastest, then the last three, slower and slower. */
const FASTEST = 0.52;
const LAST_THREE = [0.76, 0.95, 1.2] as const;

/** A card takes this long to go to its place, while the next one comes. */
export const TRAVEL = 0.38;
/** The pouch goes, then the row, and the lights go down. */
const DARK = 0.85;
const FLAG = 1.2;
const BADGE = 1.1;
/** The note climbs further, and slower at the end, for an Élite. */
const NOTE = { gold: 1.25, elite: 1.6 };
const ENTER = 0.5;
export const TURN = 0.6;
/** The card alone in the light, to be looked at. */
const HOLD = { gold: 0.9, elite: 1.4 };
const SETTLE = 0.7;

export interface CardBeat {
  /** Its place in `OpeningPlan.cards`. */
  card: number;
  /** Its light in the mouth, then the card itself, which is `there` once it is in front of the player. */
  at: number;
  rise: number;
  there: number;
  /** An Or or an Élite comes with its back turned; null for the others. */
  turn: number | null;
  /** It goes to its place, and the next one comes. */
  leave: number;
}

export interface Rhythm {
  cut: number;
  /** The strip comes off. */
  off: number;
  /** The pouch is open, where the cards come out. */
  open: number;
  cards: CardBeat[];
  /** The empty pouch leaves the stage. */
  empty: number;
  clues: { at: number; flag: number; badge: number; note: number } | null;
  /** `at`: the card comes into the light, face down; `hush`: it is still; `turn`: it turns over. */
  reveal: { at: number; hush: number; turn: number } | null;
  /** The cards go to their places. */
  summary: number;
  end: number;
}

/** The share of its time that the `k`th of `n` cards gets. */
function haste(k: number, n: number): number {
  if (n < MANY) return 1;
  const quick = n - LAST_THREE.length;
  if (k >= quick) return LAST_THREE[k - quick]!;
  const v = k / (quick - 1);
  return 1 - (1 - FASTEST) * v * v * (3 - 2 * v);
}

export function rhythmOf({ cards, hero, out }: OpeningPlan): Rhythm {
  const rarity = (i: number) => cards[i]!.card.rarity;
  const cut = GRAB;
  const off = cut + CUT_FOR;
  const open = off + OPEN;

  const kind = hero && rarity(0) === 3 ? "elite" : "gold";
  const hush = kind === "elite" ? HUSH : 0;
  const after = (hero ? DARK + FLAG + BADGE + NOTE[kind] + ENTER + hush + TURN + HOLD[kind] : LAST_LOOK) + SETTLE;
  const natural = out.map((i, k) => (CARD + (rarity(i) >= 2 ? STAR : 0) + (rarity(i) === 3 ? HUSH : 0)) * haste(k, out.length));
  // A pack full of stars is told faster rather than longer.
  const longest = out.length >= MANY ? LONGEST.many : hero ? LONGEST.hero : LONGEST.plain;
  const pace = Math.min(1, (longest - open - after) / Math.max(0.001, natural.reduce((a, b) => a + b, 0)));

  let t = open;
  const beats = out.map((card, k): CardBeat => {
    const length = natural[k]! * pace;
    const r = rarity(card);
    const quick = Math.min(1, haste(k, out.length)) * pace;
    const at = t;
    const rise = at + ((k > 0 ? PASS : 0) + GLOW[r]) * quick;
    const there = rise + RISE * quick;
    const turn = r >= 2 ? there + (r === 3 ? HUSH * pace : -EARLY * quick) : null;
    t += length + (!hero && k === out.length - 1 ? LAST_LOOK : 0);
    return { card, at, rise, there, turn, leave: t };
  });

  const empty = t;
  const take = (seconds: number) => {
    const at = t;
    t += seconds;
    return at;
  };
  let clues: Rhythm["clues"] = null;
  let reveal: Rhythm["reveal"] = null;
  if (hero) {
    clues = { at: take(DARK), flag: take(FLAG), badge: take(BADGE), note: take(NOTE[kind]) };
    reveal = { at: take(ENTER), hush: take(hush), turn: take(TURN + HOLD[kind]) };
  }
  const summary = take(SETTLE);
  return { cut, off, open, cards: beats, empty, clues, reveal, summary, end: t };
}

/** The label a timeline is at. Labels that share an instant follow the order they were given in: the last one holds. */
export function stepAt(labels: Record<string, number>, time: number): string {
  let step = "";
  let since = -Infinity;
  for (const [label, at] of Object.entries(labels)) {
    if (at <= time + 1e-4 && at >= since) {
      step = label;
      since = at;
    }
  }
  return step;
}
