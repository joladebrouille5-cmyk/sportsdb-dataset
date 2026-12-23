/**
 * When each thing happens in an opening, in seconds from the touch at normal speed. Pure: the timeline (timeline.ts) plays
 * these times, and the tests hold them to the limits of the game: 6 s for a pack of Bronze and Argent, 14 s otherwise.
 */
import type { OpeningPlan } from "../../economy/opening";

/** Before an Élite turns over, nothing moves. An Or has no such beat: the player learns what the silence means. */
export const HUSH = 0.5;
const LONGEST = 14;

/** The pack trembles until it opens; less for a pack that has no clue to give afterwards. */
const CHARGE = { hero: 1.5, plain: 1.25 };
/** From the tear to the dark, or to the cards that come straight out of the pack. */
const TORN = { hero: 0.75, plain: 0.4 };
const BEAM = 0.35;
const FLAG = 1.2;
const BADGE = 1.1;
/** The note climbs further, and slower at the end, for an Élite. */
const NOTE = { gold: 1.25, elite: 1.6 };
const ENTER = 0.5;
export const TURN = 0.6;
/** The card alone in the light, to be looked at. */
const HOLD = { gold: 0.9, elite: 1.4 };

const DEAL = 0.55;
/** A star of the hand: it turns, and is looked at. */
const STAR = 0.62;
const REST = 0.8;
/** The last hand of a pack without Or stays a little longer: it is all there is to see. */
const LAST_LOOK = 0.45;
const SETTLE = 0.7;

export interface HandBeats {
  deal: number;
  /** `at`: the light is on it; `turn`: it turns over, later than `at` when it is an Élite. */
  stars: { at: number; turn: number }[];
  /** The others turn over together; null when there are none. */
  rest: number | null;
  end: number;
}

export interface Rhythm {
  burst: number;
  clues: { at: number; flag: number; badge: number; note: number } | null;
  /** `at`: the card comes into the light, face down; `hush`: it is still; `turn`: it turns over. */
  reveal: { at: number; hush: number; turn: number } | null;
  hands: HandBeats[];
  /** The cards go to their places. */
  summary: number;
  end: number;
}

export function rhythmOf({ cards, hero, hands }: OpeningPlan): Rhythm {
  const isElite = (i: number) => cards[i]!.card.rarity === 3;
  const burst = hero ? CHARGE.hero : CHARGE.plain;
  let t = burst + (hero ? TORN.hero : TORN.plain);
  const take = (seconds: number) => {
    const at = t;
    t += seconds;
    return at;
  };

  let clues: Rhythm["clues"] = null;
  let reveal: Rhythm["reveal"] = null;
  if (hero) {
    const kind = isElite(0) ? "elite" : "gold";
    clues = { at: take(BEAM), flag: take(FLAG), badge: take(BADGE), note: take(NOTE[kind]) };
    reveal = { at: take(ENTER), hush: take(isElite(0) ? HUSH : 0), turn: take(TURN + HOLD[kind]) };
  }

  // A pack full of stars is told faster rather than longer.
  const starTime = (i: number) => (isElite(i) ? HUSH : 0) + STAR;
  const natural = hands.reduce((sum, h) => sum + h.stars.reduce((s, i) => s + starTime(i), 0), 0);
  const fixed = hands.reduce((sum, h) => sum + DEAL + (h.rest.length ? REST : 0), 0);
  const pace = natural > 0 ? Math.min(1, (LONGEST - SETTLE - t - fixed) / natural) : 1;

  const beats = hands.map((h): HandBeats => {
    const deal = take(DEAL);
    const stars = h.stars.map((i) => {
      const at = take(starTime(i) * pace);
      return { at, turn: at + (isElite(i) ? HUSH * pace : 0) };
    });
    return { deal, stars, rest: h.rest.length ? take(REST) : null, end: t };
  });
  if (!hero) t += LAST_LOOK;
  const summary = take(SETTLE);
  return { burst, clues, reveal, hands: beats, summary, end: t };
}
