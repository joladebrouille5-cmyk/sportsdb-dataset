import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { RawCatalog } from "../../../data/types";
import { teamOfNote } from "./balance";
import { FootMatch, simulateQuick } from "./sim";
import type { FootEvent, FootResult, MatchSetup } from "./types";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const taken = new Set<string>();
const home = teamOfNote(cat, 75, makeRng(1), "Nord", taken);
const away = teamOfNote(cat, 75, makeRng(2), "Sud", taken);

const setup = (seed: number, more: Partial<MatchSetup> = {}): MatchSetup => ({
  seed, home, away, userSide: "home", tactics: ["equilibre", "equilibre"], ...more,
});

type Choose = (d: Extract<FootEvent, { t: "decision" }>) => string;
const neutral: Choose = (d) => d.options.find((o) => o.neutral)!.id;
const nth = (i: number): Choose => (d) => d.options[i % d.options.length]!.id;

function play(s: MatchSetup, choose: Choose = neutral): { result: FootResult; batches: FootEvent[][] } {
  const match = new FootMatch(s);
  const batches: FootEvent[][] = [];
  while (!match.done) {
    const batch = match.next();
    batches.push(batch);
    const last = batch.at(-1);
    if (last?.t === "decision") match.decide(choose(last));
  }
  return { result: match.result(), batches };
}

/** Many matches, with every kind of answer to the decisions. */
const games = (n: number, more: Partial<MatchSetup> = {}) =>
  Array.from({ length: n }, (_, seed) => ({ seed, ...play(setup(seed, more), nth(seed)) }));
const many = games(600);
const decisionsOf = (events: FootEvent[]) => events.flatMap((e) => (e.t === "decision" ? [e] : []));

/** Follows who is on the pitch, and fails on an event naming someone who is not. */
function followPitch(s: MatchSetup, events: FootEvent[]): void {
  const on = { home: new Set(s.home.xi.map((c) => c.id)), away: new Set(s.away.xi.map((c) => c.id)) };
  const bench = { home: new Set(s.home.bench.map((c) => c.id)), away: new Set(s.away.bench.map((c) => c.id)) };
  const changes = { home: 0, away: 0 };
  const here = (side: "home" | "away", id: string, e: FootEvent) => expect(on[side].has(id), JSON.stringify(e)).toBe(true);
  for (const e of events) {
    if (e.t === "goal") {
      const other = e.side === "home" ? "away" : "home";
      here(e.kind === "csc" ? other : e.side, e.scorer, e);
      if (e.assist !== null) {
        expect(e.assist).not.toBe(e.scorer);
        here(e.side, e.assist, e);
      }
    } else if (e.t === "chance" || e.t === "card") {
      here(e.side, e.player, e);
      if (e.t === "card" && e.color === "rouge") on[e.side].delete(e.player);
    } else if (e.t === "injury") {
      here(e.side, e.player, e);
      on[e.side].delete(e.player);
    } else if (e.t === "sub") {
      expect(bench[e.side].has(e.in), JSON.stringify(e)).toBe(true);
      // The player coming off is on the pitch, or has just left it injured.
      on[e.side].delete(e.out);
      bench[e.side].delete(e.in);
      on[e.side].add(e.in);
      expect(++changes[e.side]).toBeLessThanOrEqual(5);
    }
    expect(on.home.size).toBeLessThanOrEqual(11);
    expect(on.away.size).toBeLessThanOrEqual(11);
  }
}

describe("FootMatch", () => {
  it("même graine, mêmes événements", () => {
    expect(play(setup(7), nth(0)).result).toEqual(play(setup(7), nth(0)).result);
    expect(play(setup(7)).result.events).not.toEqual(play(setup(8)).result.events);
  });

  it("decide sans décision en attente, ou avec un choix inconnu : erreur", () => {
    const match = new FootMatch(setup(3));
    expect(() => match.decide("garder")).toThrow();
    while (match.next().at(-1)?.t !== "decision");
    expect(() => match.next()).toThrow();
    expect(() => match.decide("n'importe quoi")).toThrow();
    expect(() => match.result()).toThrow();
  });

  it("minutes croissantes de 1 à 90, temps additionnel jusqu'à 95", () => {
    for (const { result } of many) {
      const mins = result.events.map((e) => e.min);
      expect(mins[0]).toBe(1);
      expect(mins).toEqual([...mins].sort((a, b) => a - b));
      const end = result.events.at(-1)!;
      expect(end).toMatchObject({ t: "whistle", kind: "end" });
      expect(end.min).toBeGreaterThanOrEqual(90);
      expect(end.min).toBeLessThanOrEqual(95);
    }
  });

  it("buteur, passeur, tireur, fautif : toujours sur le terrain à ce moment", () => {
    for (const { seed, result } of many) followPitch(setup(seed), result.events);
  });

  it("le score est le nombre de buts, et les buts comptent comme tirs cadrés", () => {
    for (const { result } of many) {
      const goals = (side: string) => result.events.filter((e) => e.t === "goal" && e.side === side).length;
      expect(result.score).toEqual([goals("home"), goals("away")]);
      expect(result.stats.onTarget[0]).toBeGreaterThanOrEqual(result.score[0]);
      expect(result.stats.shots[0]).toBeGreaterThanOrEqual(result.stats.onTarget[0]);
      expect(result.stats.possession[0] + result.stats.possession[1]).toBe(100);
    }
  });

  it("2 ou 3 décisions quand l'utilisateur joue, 3 choix, un seul neutre", () => {
    const seen = new Set<string>();
    for (const { result } of many) {
      const decisions = decisionsOf(result.events);
      expect(decisions.length).toBeGreaterThanOrEqual(2);
      expect(decisions.length).toBeLessThanOrEqual(3);
      expect(decisions.filter((d) => d.id === "mi-temps")).toHaveLength(1);
      for (const d of decisions) {
        seen.add(d.id);
        expect(d.options).toHaveLength(3);
        expect(new Set(d.options.map((o) => o.id)).size).toBe(3);
        expect(d.options.filter((o) => o.neutral)).toHaveLength(1);
      }
    }
    expect([...seen].sort()).toEqual(["blessure", "changements", "fin", "mi-temps", "rouge"]);
  });

  it("personne ne décide dans un match entre ordinateurs", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(decisionsOf(play(setup(seed, { userSide: null })).result.events)).toEqual([]);
    }
  });

  it("simulateQuick : aucune décision, et le même match que des choix neutres", () => {
    for (let seed = 0; seed < 100; seed++) {
      const quick = simulateQuick(setup(seed));
      expect(decisionsOf(quick.events)).toEqual([]);
      const played = play(setup(seed)).result;
      expect(quick).toEqual({ ...played, events: played.events.filter((e) => e.t !== "decision") });
    }
  });

  it("au plus 2 temps forts hors buts par tranche, et un résumé à chaque tranche", () => {
    for (const { result } of many) {
      let chances = 0;
      let phases = 0;
      for (const e of result.events) {
        if (e.t === "chance") expect(++chances).toBeLessThanOrEqual(2);
        if (e.t === "phase") {
          chances = 0;
          phases++;
        }
      }
      expect(phases).toBe(6);
    }
  });

  it("le radar suit la tranche : ballon près du but visé, élan entre -1 et 1", () => {
    for (const { result } of many.slice(0, 200)) {
      const goals: ("home" | "away")[] = [];
      for (const e of result.events) {
        if (e.t === "goal") goals.push(e.side);
        if (e.t !== "phase") continue;
        expect(Math.abs(e.momentum)).toBeLessThanOrEqual(1);
        expect(e.ball.length % 2).toBe(0);
        expect(e.ball.every((v) => v >= 0 && v <= 1)).toBe(true);
        const xs = e.ball.filter((_, i) => i % 2 === 0);
        for (const side of goals) expect(xs).toContain(side === "home" ? 1 : 0);
        goals.length = 0;
      }
    }
  });

  it("notes de 3 à 10 pour chaque joueur entré, l'homme du match a la meilleure", () => {
    for (const { result } of many) {
      const values = Object.values(result.ratings);
      expect(values.length).toBeGreaterThanOrEqual(22);
      expect(values.every((v) => v >= 3 && v <= 10)).toBe(true);
      expect(result.ratings[result.motm]).toBe(Math.max(...values));
    }
  });

  it("un choix ne change rien à ce qui ne le concerne pas : les incidents d'en face restent les mêmes", () => {
    const theirs = (events: FootEvent[]) =>
      events.flatMap((e) => ((e.t === "card" || e.t === "injury") && e.side === "away" ? [`${e.min} ${e.t} ${e.player}`] : []));
    for (let seed = 0; seed < 200; seed++) {
      const a = play(setup(seed), nth(0)).result.events;
      const b = play(setup(seed), nth(2)).result.events;
      expect(theirs(a)).toEqual(theirs(b));
      expect(a.at(-1)!.min).toBe(b.at(-1)!.min);
      // Up to the first question, there was nothing to choose.
      const first = a.findIndex((e) => e.t === "decision");
      expect(b.slice(0, first + 1)).toEqual(a.slice(0, first + 1));
    }
  });

  it("sans remplaçant : la 60e devient un choix d'attitude, un blessé n'est pas remplacé", () => {
    const short = { home: { ...home, bench: [] }, away: { ...away, bench: [] } };
    let injuries = 0;
    for (const { seed, result } of games(600, short)) {
      followPitch(setup(seed, short), result.events);
      for (const d of decisionsOf(result.events)) {
        expect(d.id).not.toBe("blessure");
        if (d.id === "changements") expect(d.options.map((o) => o.id)).toEqual(["attaque", "garder", "ferme"]);
      }
      injuries += result.events.filter((e) => e.t === "injury").length;
      expect(result.events.some((e) => e.t === "sub")).toBe(false);
    }
    expect(injuries).toBeGreaterThan(50);
  });

  it("gardien exclu : le gardien remplaçant entre aussitôt", () => {
    const keepers = new Set([home.xi[0]!.id, away.xi[0]!.id]);
    let seen = 0;
    for (let seed = 0; seed < 8000; seed++) {
      const events = simulateQuick(setup(seed)).events;
      const i = events.findIndex((e) => e.t === "card" && e.color === "rouge" && keepers.has(e.player));
      if (i < 0) continue;
      const red = events[i] as Extract<FootEvent, { t: "card" }>;
      const sheet = red.side === "home" ? home : away;
      const spare = sheet.bench.find((c) => c.pos === "G")!;
      const out = events.filter((e) => e.t === "sub" && e.side === red.side);
      // Unless the backup was already on, or no change was left.
      if (out.some((e) => e.min < red.min && e.t === "sub" && e.in === spare.id) || out.length >= 5) continue;
      expect(events.slice(i + 1).find((e) => e.t === "sub" && e.side === red.side)).toMatchObject({ in: spare.id, min: red.min });
      seen++;
    }
    expect(seen).toBeGreaterThan(0);
  });
});
