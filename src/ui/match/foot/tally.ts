/**
 * What may be said of the match at a minute: the figures and who is on top. The engine counts a batch at once; the screen
 * never says more than what the clock has reached. A shot that is told counts when it has been seen, the others come in
 * one by one with the time that goes by, and the end of each batch is the engine's to the unit.
 */
import type { LiveStats } from "../../../match/sports/foot/types";
import type { Told } from "./script";

export interface Figures {
  stats: LiveStats;
  /** Who was on top, from -1 (away) to 1 (home): the quarters played, then the one under way. */
  quarters: number[];
}
/** A batch: its events, the minutes it covers, and the engine's figures at its end. */
export interface Lot { events: Told[]; from: number; to: number; engine: LiveStats }

type Pair = [number, number];
const NOTHING: LiveStats = { possession: [50, 50], shots: [0, 0], onTarget: [0, 0] };
const QUARTERS = 6;
/** Five shots more than the other side fill a quarter, as in the engine. */
const FULL = 5;
/** Where a side's first untold shot comes, between two shares of the time: the two sides never tick together. */
const OFFSET: Pair = [0.35, 0.7];
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const plus = (a: Pair, b: Pair): Pair => [a[0] + b[0], a[1] + b[1]];

const shotOf = (e: Told) => (e.t === "goal" || e.t === "chance" ? { side: e.side === "home" ? 0 : 1, on: e.t === "goal" || e.outcome === "arret" } as const : null);

export class Tally {
  private lot: Lot = { events: [], from: 0, to: 0, engine: NOTHING };
  /** The figures the batch started from. */
  private base: LiveStats = NOTHING;
  private seen: { shots: Pair; onTarget: Pair } = { shots: [0, 0], onTarget: [0, 0] };
  /** The shots nobody tells, with the minute each one counts from. */
  private quiet: { side: 0 | 1; on: boolean; min: number }[] = [];
  private closed: number[] = [];
  /** The shots when the quarter under way started. */
  private opened: Pair = [0, 0];
  /** What possession adds to the shots in the quarter under way: at the start of the batch, and at its end. */
  private lean = { from: 0, to: 0 };

  /** A new batch. The one before is over: its figures are the engine's. */
  open(lot: Lot): void {
    this.base = this.lot.engine;
    this.lot = lot;
    this.seen = { shots: [0, 0], onTarget: [0, 0] };
    const { events, from, to, engine } = lot;
    this.quiet = ([0, 1] as const).flatMap((side) => {
      const told = events.flatMap((e) => shotOf(e) ?? []).filter((s) => s.side === side);
      const n = engine.shots[side] - this.base.shots[side] - told.length;
      const on = engine.onTarget[side] - this.base.onTarget[side] - told.filter((s) => s.on).length;
      return Array.from({ length: Math.max(0, n) }, (_, k) => ({
        side, min: from + ((k + OFFSET[side]) / n) * (to - from),
        // Those on target are spread among the others.
        on: Math.floor(((k + 1) * on) / n) > Math.floor((k * on) / n),
      }));
    });
    const phase = events.find((e) => e.t === "phase");
    this.lean = { from: this.lean.to, to: phase ? phase.momentum - this.ahead(engine.shots) : this.lean.to };
  }

  /** An event has just been seen. The end of a quarter closes it, and starts the next one from nothing. */
  see(event: Told): void {
    const shot = shotOf(event);
    if (shot) {
      this.seen.shots[shot.side]++;
      if (shot.on) this.seen.onTarget[shot.side]++;
    }
    if (event.t !== "phase") return;
    this.closed.push(event.momentum);
    this.opened = [...event.stats.shots];
    this.lean = { from: 0, to: 0 };
  }

  at(minute: number): Figures {
    const { from, to, engine } = this.lot;
    const gone = to > from ? clamp((minute - from) / (to - from), 0, 1) : 1;
    const come: Pair = [0, 0];
    const comeOn: Pair = [0, 0];
    for (const { side, on, min } of this.quiet) {
      if (min > minute) continue;
      come[side]++;
      if (on) comeOn[side]++;
    }
    const shots = plus(plus(this.base.shots, this.seen.shots), come);
    const home = Math.round(this.base.possession[0] + (engine.possession[0] - this.base.possession[0]) * gone);
    // By twentieths: what shows it is not written again at every picture.
    const now = Math.round(clamp(this.ahead(shots) + this.lean.from + (this.lean.to - this.lean.from) * gone, -1, 1) * 20) / 20;
    return {
      stats: { possession: [home, 100 - home], shots, onTarget: plus(plus(this.base.onTarget, this.seen.onTarget), comeOn) },
      quarters: this.closed.length < QUARTERS ? [...this.closed, now] : [...this.closed],
    };
  }

  private ahead(shots: Pair): number {
    return (shots[0] - this.opened[0] - (shots[1] - this.opened[1])) / FULL;
  }
}
