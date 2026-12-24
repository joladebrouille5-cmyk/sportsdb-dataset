/**
 * What makes a match last: it asks the engine for its batches of events, gives each one to the screen with the time it
 * has to show it, and waits for the player's decisions. For any sport: it knows neither goals nor teams.
 */
import type { DecisionEvent, MatchRunner } from "../../match/engine";

export type Speed = 1 | 2;
export interface Clock {
  /** Milliseconds since the clock started. */
  now(): number;
  wait(ms: number): Promise<void>;
}
/** Why a match is stopped: the app is out of sight, a screen reader reads a decision. */
export type Pause = "hidden" | "reading";
/** A clock that the match can be stopped with. It goes on once no reason to stop is left, whichever ends first. */
export interface MatchClock extends Clock {
  pause(why: Pause): void;
  resume(why: Pause): void;
}

/** What shows the match. */
export interface MatchUi<E> {
  /** Shows a batch, in `phaseMs` or longer when it needs to; ends once it has all been seen. */
  onEvents(events: Exclude<E, DecisionEvent>[], phaseMs: number): Promise<void>;
  /**
   * The id of the option chosen, or null for the neutral one. After DECISION_MS the match goes on without it: `left` says
   * how many milliseconds remain, and an answer given while some do is always taken.
   */
  onDecision(decision: DecisionEvent, left: () => number): Promise<string | null>;
}

export interface MatchPlay<R> {
  done: Promise<R>;
  /** « Résultat direct »: the rest at once, with the neutral options. The screen is not given anything any more. */
  finishNow(): void;
  /** Takes effect at once, in the middle of a phase too. */
  setSpeed(speed: Speed): void;
}

/** A phase at normal speed. */
export const PHASE_MS = 12_000;
export const DECISION_MS = 10_000;
/** Football's phase, a quarter of an hour, in the minutes of the events. */
const QUARTER = 15;

export interface PlayOptions {
  speed: Speed;
  clock: Clock;
  /** How long a phase of this sport is, in the minutes of its events. */
  phase?: number;
}

export function playMatch<E extends { t: string; min: number }, R>(
  m: MatchRunner<E, R>,
  ui: MatchUi<E>,
  { speed: first, clock, phase = QUARTER }: PlayOptions,
): MatchPlay<R> {
  let speed = first;
  let finishing = false;
  let finish!: () => void;
  const finished = new Promise<void>((done) => (finish = done));
  let turned!: () => void;
  let turn = new Promise<void>((done) => (turned = done));

  /** Lets `ms` go by, counted at normal speed. */
  const hold = async (ms: number) => {
    let left = ms;
    while (left > 0.5 && !finishing) {
      const start = clock.now();
      const at = speed;
      await Promise.race([clock.wait(left / at), turn, finished]);
      left -= (clock.now() - start) * at;
    }
  };

  const ask = (decision: DecisionEvent): Promise<string | null> => {
    const until = clock.now() + DECISION_MS;
    const left = () => (finishing ? 0 : Math.max(0, until - clock.now()));
    const late = async () => {
      // A timer may ring a hair early: the time is up when the clock says so, not before.
      while (left() > 0) await Promise.race([clock.wait(left()), finished]);
      return null;
    };
    return Promise.race([ui.onDecision(decision, left), late()]);
  };

  const run = async (): Promise<R> => {
    let minute = 0;
    while (!m.done) {
      const batch = m.next();
      const last = batch.at(-1);
      if (!last) break;
      const asked = last.t === "decision" ? (last as unknown as DecisionEvent) : null;
      if (!finishing) {
        // A batch that stops on a decision has its share of the phase; stoppage time adds nothing to the last one.
        const ms = PHASE_MS * Math.min(1, (last.min - minute) / phase);
        const events = (asked ? batch.slice(0, -1) : batch) as Exclude<E, DecisionEvent>[];
        if (events.length > 0 || ms > 0) {
          await Promise.race([Promise.all([ui.onEvents(events, ms / speed), hold(ms)]), finished]);
        }
      }
      minute = last.min;
      if (!asked) continue;
      const answer = finishing ? null : await ask(asked);
      m.decide(answer ?? asked.options.find((o) => o.neutral)!.id);
    }
    return m.result();
  };

  return {
    done: run(),
    finishNow() {
      finishing = true;
      finish();
    },
    setSpeed(next) {
      if (next === speed) return;
      speed = next;
      turned();
      turn = new Promise((done) => (turned = done));
    },
  };
}

/** The timers of the page, or those of a test. */
interface Host { now(): number; set(run: () => void, ms: number): number; clear(id: number): void }
const page: Host = {
  now: () => performance.now(),
  set: (run, ms) => window.setTimeout(run, ms),
  clear: (id) => window.clearTimeout(id),
};

/** The real time, that stops and starts again where it was. */
export function matchClock(host: Host = page): MatchClock {
  const stops = new Set<Pause>();
  let since: number | null = host.now();
  let before = 0;
  const now = () => before + (since === null ? 0 : host.now() - since);
  interface Wait { at: number; done: () => void; timer: number }
  const waits = new Set<Wait>();
  const arm = (w: Wait) => {
    w.timer = host.set(() => {
      waits.delete(w);
      w.done();
    }, Math.max(0, w.at - now()));
  };
  return {
    now,
    wait: (ms) =>
      new Promise((done) => {
        const w: Wait = { at: now() + ms, done, timer: 0 };
        waits.add(w);
        if (since !== null) arm(w);
      }),
    pause(why) {
      stops.add(why);
      if (since === null) return;
      before = now();
      since = null;
      for (const w of waits) host.clear(w.timer);
    },
    resume(why) {
      stops.delete(why);
      if (since !== null || stops.size > 0) return;
      since = host.now();
      waits.forEach(arm);
    },
  };
}
