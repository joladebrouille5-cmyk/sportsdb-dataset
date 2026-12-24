import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { RawCatalog } from "../../../data/types";
import { teamOfNote } from "../../../match/sports/foot/balance";
import { FootMatch } from "../../../match/sports/foot/sim";
import type { FootEvent, MatchSetup } from "../../../match/sports/foot/types";
import { GOAL, LENGTH, WIDTH } from "./field";
import { ballAt, minuteAt, READ_MS, writePlay, type Lineups, type Play, type Told } from "./script";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

interface Scene { play: Play; events: Told[]; before: Lineups; min: number }

/** Every batch of a match, staged one after the other as the screen does it. */
function stage(seed: number, speed: 1 | 2): Scene[] {
  const rng = makeRng(seed);
  const setup: MatchSetup = {
    seed, userSide: "home", tactics: ["equilibre", "pressing"],
    home: teamOfNote(cat, 74, rng.fork("a"), "Colmar"), away: teamOfNote(cat, 70, rng.fork("b"), "Albi"),
  };
  const match = new FootMatch(setup);
  const scenes: Scene[] = [];
  let lineups: Lineups = [setup.home.xi.map((c) => c.id), setup.away.xi.map((c) => c.id)];
  let start: Play["last"] | null = null;
  let from = 0;
  while (!match.done) {
    const batch = match.next();
    const last = batch.at(-1)!;
    const events = batch.filter((e): e is Told => e.t !== "decision");
    const play = writePlay({
      events, from, to: last.min, ms: 12_000 * Math.min(1, (last.min - from) / 15), speed, start,
      lineups, formations: [setup.home.squad.formation, setup.away.squad.formation], rng: rng.fork(`${last.min}`),
    });
    scenes.push({ play, events, before: lineups, min: last.min });
    lineups = play.lineups;
    start = events.some((e) => e.t === "whistle" && e.kind !== "start") ? null : play.last;
    from = last.min;
    if (last.t === "decision") match.decide(last.options.find((o) => o.neutral)!.id);
  }
  return scenes;
}

const scenes = [1, 2].flatMap((speed) => Array.from({ length: 24 }, (_, seed) => stage(seed + 1, speed as 1 | 2)));
const every = scenes.flat();
const cueOf = (s: Scene, e: FootEvent) => s.play.cues.find((c) => c.event === e)!;

describe("writePlay", () => {
  it("dit chaque événement une fois, dans l’ordre du match", () => {
    for (const s of every) {
      expect(s.play.cues.map((c) => c.event)).toEqual(s.events);
      for (const [i, c] of s.play.cues.entries()) if (i > 0) expect(c.at).toBeGreaterThanOrEqual(s.play.cues[i - 1]!.at);
    }
  });

  it("un penalty est sifflé dans sa minute : l'horloge n'est jamais en retard sur ce que dit le bandeau", () => {
    let spots = 0;
    for (const { play } of every) {
      for (const spot of play.spots) {
        spots++;
        const { event } = play.cues.find((c) => c.at >= spot.at)!;
        expect(minuteAt(play, spot.at)).toBeGreaterThan(event.min - 1);
        expect(minuteAt(play, spot.at)).toBeLessThanOrEqual(event.min);
      }
    }
    expect(spots).toBeGreaterThan(5);
  });

  it("le ballon est dans le but au moment où le but est annoncé, jamais après", () => {
    let goals = 0;
    for (const s of every) {
      for (const e of s.events) {
        if (e.t !== "goal") continue;
        goals++;
        const { at } = cueOf(s, e);
        const ball = ballAt(s.play.touches, at);
        const line = e.side === "home" ? ball.x - LENGTH : -ball.x;
        expect(line).toBeGreaterThanOrEqual(0);
        expect(line).toBeLessThan(GOAL.depth);
        expect(Math.abs(ball.y - WIDTH / 2)).toBeLessThan(GOAL.half);
        expect(ball.z).toBeLessThan(GOAL.height);
        // Just before, it had not crossed the line.
        const just = ballAt(s.play.touches, at - 200);
        expect(e.side === "home" ? just.x < LENGTH : just.x > 0).toBe(true);
      }
    }
    expect(goals).toBeGreaterThan(60);
  });

  it("c’est le buteur qui frappe, servi par son passeur", () => {
    for (const s of every) {
      let lineups = s.before;
      for (const e of s.events) {
        if (e.t === "sub") {
          const side = e.side === "home" ? 0 : 1;
          lineups = lineups.map((ids, i) => (i === side ? ids.map((id) => (id === e.out ? e.in : id)) : ids)) as Lineups;
        }
        if (e.t !== "goal" && e.t !== "chance") continue;
        const { at } = cueOf(s, e);
        const shot = s.play.touches.filter((t) => t.leaves === "tir" && t.at < at).at(-1)!;
        const own = e.side === "home" ? 0 : 1;
        const csc = e.t === "goal" && e.kind === "csc";
        const side = csc ? 1 - own : own;
        expect(shot.who).toEqual({ side, slot: lineups[side]!.indexOf(e.t === "goal" ? e.scorer : e.player) });
        if (e.t === "goal" && e.assist) {
          const others = s.play.touches.filter((t) => t.at < shot.at && t.who && t.who.slot !== shot.who!.slot);
          expect(others.at(-1)!.who).toEqual({ side: own, slot: lineups[own].indexOf(e.assist) });
        }
      }
    }
  });

  it("laisse le temps de lire chaque temps fort", () => {
    for (const [i, match] of scenes.entries()) {
      const speed = i < 24 ? 1 : 2;
      for (const s of match) {
        const told = s.play.cues.filter((c) => c.event.t !== "phase");
        for (const [k, c] of told.entries()) {
          if (k > 0) expect((c.at - told[k - 1]!.at) / speed).toBeGreaterThanOrEqual(READ_MS[speed] - 1);
        }
        const last = told.at(-1);
        if (last && last.event.t !== "whistle") expect(s.play.ms - last.at).toBeGreaterThanOrEqual(900);
      }
    }
  });

  it("la montre avance sans recul, et marque la minute de ce qui est raconté", () => {
    for (const s of every) {
      let was = -1;
      for (let at = 0; at <= s.play.ms + 500; at += 250) {
        const minute = minuteAt(s.play, at);
        expect(minute).toBeGreaterThanOrEqual(was);
        was = minute;
      }
      expect(was).toBe(s.min);
      for (const { at, event } of s.play.cues) {
        if (event.t === "goal") expect(Math.floor(minuteAt(s.play, at)) + 1, JSON.stringify([event.min, s.play.clock])).toBe(event.min);
      }
    }
  });

  it("ne rallonge un quart d’heure que quand il s’y passe beaucoup de choses", () => {
    for (const [i, match] of scenes.entries()) {
      const length = match.reduce((sum, s) => sum + s.play.ms, 0) / (i < 24 ? 1 : 2);
      expect(length).toBeGreaterThanOrEqual((i < 24 ? 72_000 : 36_000) - 1);
      expect(length).toBeLessThanOrEqual(i < 24 ? 100_000 : 62_000);
    }
  });

  it("le ballon ne saute jamais : il roule, il vole, ou il est replacé sur un arrêt de jeu", () => {
    for (const { play } of every) {
      for (const [i, t] of play.touches.entries()) {
        if (i === 0) continue;
        const was = play.touches[i - 1]!;
        expect(t.at).toBeGreaterThan(was.at);
        const far = Math.hypot(t.x - was.x, t.y - was.y);
        if (was.leaves === "mort") continue;
        // Metres a second, at normal speed: only a shot goes faster than a long ball.
        const pace = far / ((t.at - was.at) / 1000);
        expect(pace, JSON.stringify([play.touches[i - 2], was, t])).toBeLessThan(was.leaves === "tir" ? 110 : 70);
      }
    }
  });

  it("le ballon vit d’un bout à l’autre, et reste au-delà de la fin pour une décision", () => {
    for (const { play } of every) {
      expect(play.touches[0]!.at).toBeLessThanOrEqual(0);
      expect(play.touches.at(-1)!.at).toBeGreaterThanOrEqual(play.ms + 1_500);
      const inPlay = play.touches.filter((t) => t.leaves !== "mort");
      expect(inPlay.length).toBeGreaterThan(play.ms / 1_700);
    }
  });
});
