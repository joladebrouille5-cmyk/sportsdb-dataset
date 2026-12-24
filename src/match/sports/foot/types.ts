import type { Crest } from "../../../club/crest";
import type { Chemistry } from "../../../club/chemistry";
import type { Squad } from "../../../club/squad";
import type { Card } from "../../../data/types";
import type { DecisionEvent, Side } from "../../engine";

export type TacticId = "pressing" | "equilibre" | "contre";
export type Mode = "normal" | "attaque" | "ferme";
/** `xi[i]` stands on slot `i` of the squad's formation. `style` is the habit of play of a computer's club. */
export interface TeamSheet {
  name: string; short: string; crest: Crest | null; squad: Squad; xi: Card[]; bench: Card[]; chem: Chemistry; style: TacticId | null;
}
/** `tactics` is home then away. A computer side with a `style` chooses its own instead (see `computerTactic`). */
export interface MatchSetup { seed: number; home: TeamSheet; away: TeamSheet; userSide: Side | null; tactics: [TacticId, TacticId] }
/** All pairs are home then away. `possession` is in percent and adds up to 100; goals count as shots on target. */
export interface LiveStats { possession: [number, number]; shots: [number, number]; onTarget: [number, number] }
export type GoalKind = "jeu" | "tete" | "loin" | "contre" | "penalty" | "csc";

/**
 * `side` is the team the event is good or bad for: for a goal, the team that scores (with `csc`, the scorer plays for
 * the other one). Players are card ids.
 *
 * `phase` closes each quarter of an hour. `stats` count from kick-off. `momentum` goes from -1 (away on top) to +1
 * (home on top), over that quarter. `ball` is the path of the ball over that quarter for a small radar, as points
 * flattened to [x0, y0, x1, y1, …]: `x` runs along the pitch from the home goal (0) to the away goal (1), `y` across it,
 * both from 0 to 1. Teams never change ends: home always attacks towards x = 1. A goal is the point x = 1 (home) or
 * x = 0 (away), followed by the centre spot.
 */
export type FootEvent =
  | { t: "goal"; min: number; side: Side; scorer: string; assist: string | null; kind: GoalKind; text: string }
  | { t: "chance"; min: number; side: Side; player: string; outcome: "arret" | "poteau" | "a_cote" | "contre"; penalty: boolean; text: string }
  | { t: "card"; min: number; side: Side; player: string; color: "jaune" | "rouge"; text: string }
  | { t: "injury"; min: number; side: Side; player: string; text: string }
  | { t: "sub"; min: number; side: Side; out: string; in: string; text: string }
  | { t: "plan"; min: number; side: Side; text: string }
  | { t: "phase"; min: number; stats: LiveStats; momentum: number; ball: number[] }
  | { t: "whistle"; min: number; kind: "start" | "half" | "end"; text: string }
  | DecisionEvent;

/**
 * `score` and `ratings` are home then away. `ratings` has every player who came on, out of 10, by card id: one record per
 * side, as both may field the same card.
 */
export interface FootResult {
  score: [number, number]; events: FootEvent[]; ratings: [Record<string, number>, Record<string, number>];
  motm: { side: Side; id: string }; stats: LiveStats;
}

// --- What changes during a match ---

export interface Player { card: Card; stamina: number; booked: boolean }
export interface TeamState {
  side: Side;
  sheet: TeamSheet;
  /** One place per slot of the formation; `null` for a player gone and not replaced. */
  slots: (Player | null)[];
  bench: Card[];
  changes: number;
  mode: Mode;
  tactic: TacticId;
}
