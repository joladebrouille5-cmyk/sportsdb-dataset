import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { RawCatalog } from "../../../data/types";
import { teamOfNote } from "../../../match/sports/foot/balance";
import { FootMatch } from "../../../match/sports/foot/sim";
import type { LiveStats, MatchSetup } from "../../../match/sports/foot/types";
import { minuteAt, writePlay, type Lineups, type Play, type Told } from "./script";
import { Tally } from "./tally";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

interface Frame { minute: number; stats: LiveStats; quarters: number[] }
interface Lot { from: number; to: number; events: Told[]; before: LiveStats; engine: LiveStats; frames: Frame[]; end: Frame; seenAt: Map<Told, number> }

/** A match shown from the first whistle to the last, picture after picture, as the screen does it. */
function show(seed: number): Lot[] {
  const rng = makeRng(seed);
  const setup: MatchSetup = {
    seed, userSide: "home", tactics: ["equilibre", "pressing"],
    home: teamOfNote(cat, 74, rng.fork("a"), "Colmar"), away: teamOfNote(cat, 70, rng.fork("b"), "Albi"),
  };
  const match = new FootMatch(setup);
  const tally = new Tally();
  const lots: Lot[] = [];
  let lineups: Lineups = [setup.home.xi.map((c) => c.id), setup.away.xi.map((c) => c.id)];
  let start: Play["last"] | null = null;
  let from = 0;
  let engine = match.stats();
  while (!match.done) {
    const batch = match.next();
    const last = batch.at(-1)!;
    const events = batch.filter((e): e is Told => e.t !== "decision");
    const before = engine;
    engine = match.stats();
    const play = writePlay({
      events, from, to: last.min, ms: 12_000 * Math.min(1, (last.min - from) / 15), speed: 2, start,
      lineups, formations: [setup.home.squad.formation, setup.away.squad.formation], rng: rng.fork(`${last.min}`),
    });
    tally.open({ events, from, to: last.min, engine });
    const frames: Frame[] = [];
    const seenAt = new Map<Told, number>();
    let cue = 0;
    for (let at = 0; at <= play.ms; at += 33) {
      const minute = minuteAt(play, at);
      while (cue < play.cues.length && play.cues[cue]!.at <= at) {
        seenAt.set(play.cues[cue]!.event, frames.length);
        tally.see(play.cues[cue++]!.event);
      }
      frames.push({ minute, ...tally.at(minute) });
    }
    while (cue < play.cues.length) {
      seenAt.set(play.cues[cue]!.event, frames.length);
      tally.see(play.cues[cue++]!.event);
    }
    lots.push({ from, to: last.min, events, before, engine, frames, end: { minute: last.min, ...tally.at(last.min) }, seenAt });
    lineups = play.lineups;
    start = events.some((e) => e.t === "whistle" && e.kind !== "start") ? null : play.last;
    from = last.min;
    if (last.t === "decision") match.decide(last.options.find((o) => o.neutral)!.id);
  }
  return lots;
}

const matches = Array.from({ length: 30 }, (_, i) => show(i + 1));
const every = matches.flat();
const shotsOf = (e: Told, side: number) => (e.t === "goal" || e.t === "chance") && (e.side === "home" ? 0 : 1) === side;

describe("ce que l'écran dit du match, minute après minute", () => {
  it("à la fin de chaque lot, les chiffres sont ceux du moteur", () => {
    let quarters = 0;
    for (const lot of every) {
      expect(lot.end.stats).toEqual(lot.engine);
      const phase = lot.events.find((e) => e.t === "phase");
      if (phase?.t !== "phase") continue;
      quarters++;
      expect(lot.end.stats).toEqual(phase.stats);
      const closed = Math.min(6, Math.ceil(phase.min / 15));
      expect(lot.end.quarters[closed - 1]).toBeCloseTo(phase.momentum, 10);
    }
    expect(quarters).toBe(matches.length * 6);
  });

  it("un tir raconté compte quand on l'a vu, jamais avant ; les autres n'avancent pas plus vite que l'horloge", () => {
    let untold = 0;
    for (const { from, to, events, before, engine, frames, seenAt } of every) {
      for (const side of [0, 1]) {
        const told = events.filter((e) => shotsOf(e, side));
        const others = engine.shots[side]! - before.shots[side]! - told.length;
        untold += others;
        for (const [i, f] of frames.entries()) {
          const seen = told.filter((e) => seenAt.get(e)! <= i).length;
          const quiet = f.stats.shots[side]! - before.shots[side]! - seen;
          expect(quiet).toBeGreaterThanOrEqual(0);
          // At most the share of the time gone by, rounded up.
          expect(quiet).toBeLessThanOrEqual(Math.ceil(others * ((f.minute - from) / Math.max(1e-9, to - from))));
        }
      }
    }
    expect(untold).toBeGreaterThan(200);
  });

  it("rien ne recule, et jamais plus de tirs cadrés que de tirs", () => {
    for (const { before, frames, end } of every) {
      let was = before;
      for (const { stats } of [...frames, end]) {
        for (const side of [0, 1] as const) {
          expect(stats.shots[side]).toBeGreaterThanOrEqual(was.shots[side]);
          expect(stats.onTarget[side]).toBeGreaterThanOrEqual(was.onTarget[side]);
          expect(stats.onTarget[side]).toBeLessThanOrEqual(stats.shots[side]);
        }
        expect(stats.possession[0] + stats.possession[1]).toBe(100);
        was = stats;
      }
    }
  });

  it("la domination ne connaît que les quarts d'heure commencés, et part de zéro à chacun", () => {
    for (const { frames, from } of every) {
      for (const f of frames) expect(f.quarters.length).toBeLessThanOrEqual(Math.min(6, Math.floor(f.minute / 15) + 1));
      if (from % 15 === 0 && from < 90 && frames[0]!.minute === from && frames.length > 1) expect(Math.abs(frames[0]!.quarters.at(-1)!)).toBeLessThan(0.05);
    }
  });
});
