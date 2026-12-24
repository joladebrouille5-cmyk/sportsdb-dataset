/**
 * The marks out of 10: what each player did (the events), then what the match says of them without one — how their line
 * stood up to the one in front, the goals let in behind, and a little of their own. Pure.
 */
import type { Rng } from "../../../core/rng";
import type { Card, FootPos } from "../../../data/types";
import type { Side } from "../../engine";
import { ROLE, type LineForms, type Placed, type Role } from "./forces";

export interface Tally { goals: number; assists: number; saves: number; yellow: number; red: number; conceded: number }
export const emptyTally = (): Tally => ({ goals: 0, assists: 0, saves: 0, yellow: 0, red: 0, conceded: 0 });

export interface Rated {
  tally: Tally;
  /** The line the player stood in, whatever the card says. */
  role: Role;
  /** Goals of the player's side less those of the other. */
  margin: number;
  /** The team let nothing in. */
  cleanSheet: boolean;
  /** From `duel`. */
  duel: number;
  /** Minutes on the pitch. */
  minutes: number;
  /** The player's own luck of the day, from 0 to 1. */
  draw: number;
}

/** The most the match adds to or takes from the events' formula: an event always weighs more. */
const EXTRA = 0.7;
/** Under this many minutes, the match says less of a player. */
const SETTLED = 45;

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const behind = (role: Role) => role === "g" || role === "def";

/** How a player's line stood up to the one in front of it: above 0 when it had the upper hand. */
export function duel(role: Role, own: LineForms, rival: LineForms): number {
  const [mine, theirs] = role === "att" ? [own.att, rival.def] : role === "mid" ? [own.mid, rival.mid] : [own.def, rival.att];
  return mine / Math.max(1, theirs) - 1;
}

/** The mark the events alone give. */
export function eventRating({ tally: t, role, margin, cleanSheet }: Rated): number {
  return clamp(
    6 + t.goals + 0.6 * t.assists + 0.3 * t.saves - 0.2 * t.yellow - 1.5 * t.red +
      (behind(role) && cleanSheet ? 0.5 : 0) + 0.3 * Math.sign(margin),
    3, 10,
  );
}

export function rate(who: Rated): number {
  const line = clamp(2 * who.duel, -0.3, 0.3);
  const letIn = behind(who.role) ? -0.15 * Math.min(3, who.tally.conceded) : 0;
  const own = 0.8 * (who.draw - 0.5);
  const extra = clamp(line + letIn + own, -EXTRA, EXTRA) * Math.min(1, who.minutes / SETTLED);
  const base = eventRating(who);
  // To a tenth, without rounding past the most the match may add.
  const tenths = clamp(Math.round((base + extra) * 10), Math.ceil((base - EXTRA) * 10 - 1e-6), Math.floor((base + EXTRA) * 10 + 1e-6));
  return clamp(tenths / 10, 3, 10);
}

/** Who left before this minute cannot be the player of the match. */
const HOUR = 60;

/** What one side's marks are made of, noted down as the match goes. One book per side: both may field the same card. */
export class Scorebook {
  private readonly tallies = new Map<string, Tally>();
  /** When each player came on, and in which line: putting the gloves on later does not make a goalkeeper. */
  private readonly came = new Map<string, { min: number; role: Role }>();
  private readonly left = new Map<string, number>();
  /** The side's lines, added up quarter after quarter. */
  private readonly lines: LineForms = { att: 0, mid: 0, def: 0 };
  private quarters = 0;

  constructor(starters: Placed[]) {
    for (const { player, pos } of starters) this.enter(player.card.id, pos, 0);
  }

  tally(id: string): Tally {
    let t = this.tallies.get(id);
    if (!t) this.tallies.set(id, (t = emptyTally()));
    return t;
  }

  /** `pos` is the place taken. */
  enter(id: string, pos: FootPos, min: number): void {
    this.came.set(id, { min, role: ROLE[pos] });
  }

  /** The first time a player leaves is the one that counts. */
  leave(id: string, min: number): void {
    if (!this.left.has(id)) this.left.set(id, min);
  }

  /** Off the pitch before the hour, whatever the reason: too soon to be the player of the match. */
  leftEarly(id: string): boolean {
    return (this.left.get(id) ?? Infinity) < HOUR;
  }

  quarter(forms: LineForms): void {
    for (const line of ["att", "mid", "def"] as const) this.lines[line] += forms[line];
    this.quarters++;
  }

  /** The side's lines on average over the match. */
  form(): LineForms {
    const n = Math.max(1, this.quarters);
    return { att: this.lines.att / n, mid: this.lines.mid / n, def: this.lines.def / n };
  }

  /**
   * The mark of every card of the sheet that came on, by id. `luck` is drawn once per card of `sheet`, in its order,
   * played or not: a change shifts nobody else's draw.
   */
  marks(
    sheet: Card[], match: { margin: number; cleanSheet: boolean; rivalLines: LineForms; end: number }, luck: Rng,
  ): Record<string, number> {
    const { margin, cleanSheet, rivalLines, end } = match;
    const own = this.form();
    const marks: Record<string, number> = {};
    for (const card of sheet) {
      const draw = luck.next();
      const came = this.came.get(card.id);
      if (came === undefined) continue;
      const { role, min } = came;
      marks[card.id] = rate({
        tally: this.tally(card.id), role, margin, cleanSheet, draw,
        duel: duel(role, own, rivalLines), minutes: (this.left.get(card.id) ?? end) - min,
      });
    }
    return marks;
  }
}

type LeftEarly = (id: string) => boolean;
const nobody: LeftEarly = () => false;

/**
 * The best mark of both teams, a winner's at equal marks, among those who did not leave before the hour. `ratings`,
 * `score` and `early` are home then away.
 */
export function bestPlayer(
  ratings: [Record<string, number>, Record<string, number>], score: [number, number], early: [LeftEarly, LeftEarly] = [nobody, nobody],
): { side: Side; id: string } {
  let motm: { side: Side; id: string } = { side: "home", id: "" };
  let best = -1;
  ratings.forEach((marks, i) => {
    const won = score[i]! > score[1 - i]!;
    for (const [id, mark] of Object.entries(marks)) {
      if (early[i]!(id)) continue;
      const rank = mark * 100 + (won ? 1 : 0);
      if (rank > best) [best, motm] = [rank, { side: i === 0 ? "home" : "away", id }];
    }
  });
  return motm;
}
