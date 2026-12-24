import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fit, FORMATIONS } from "../../../club/formations";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { Card, RawCatalog } from "../../../data/types";
import { teamOfNote } from "./balance";
import { FootMatch, simulateQuick } from "./sim";
import { computerTactic } from "./tactics";
import type { FootEvent, FootResult, MatchSetup, TeamState } from "./types";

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
        if (e.t === "chance" && !e.penalty) expect(++chances).toBeLessThanOrEqual(2);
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

  it("notes de 3 à 10 pour chaque joueur entré, par camp ; l'homme du match a la meilleure de ceux restés jusqu'à l'heure de jeu", () => {
    for (const { result } of many) {
      const [mine, theirs] = result.ratings.map((r) => Object.values(r)) as [number[], number[]];
      expect(Math.min(mine.length, theirs.length)).toBeGreaterThanOrEqual(11);
      const all = [...mine, ...theirs];
      expect(all.every((v) => v >= 3 && v <= 10)).toBe(true);
      // Who left before the 60th minute, told by the events: replaced, injured for good or sent off.
      const early = [0, 1].map((i) => new Set(result.events.flatMap((e) =>
        e.min >= 60 || !("side" in e) || (e.side === "home" ? 0 : 1) !== i ? []
          : e.t === "sub" ? [e.out] : e.t === "card" && e.color === "rouge" ? [e.player] : e.t === "injury" ? [e.player] : [])));
      const eligible = result.ratings.flatMap((r, i) => Object.entries(r).flatMap(([id, v]) => (early[i]!.has(id) ? [] : [v])));
      const star = result.motm.side === "home" ? 0 : 1;
      expect(early[star]!.has(result.motm.id)).toBe(false);
      expect(result.ratings[star][result.motm.id]).toBe(Math.max(...eligible));
    }
  });

  it("des notes vivantes : en moyenne, pas plus de 3 titulaires d'une équipe sur la même note", () => {
    let shared = 0;
    for (const { result } of many) {
      [home, away].forEach((sheet, i) => {
        const counts = new Map<number, number>();
        for (const c of sheet.xi) counts.set(result.ratings[i]![c.id]!, (counts.get(result.ratings[i]![c.id]!) ?? 0) + 1);
        shared += Math.max(...counts.values());
      });
    }
    expect(shared / (2 * many.length)).toBeLessThanOrEqual(3);
  });

  it("un avant-centre aligné en défense centrale est noté comme le défenseur à côté de lui", () => {
    const slots = FORMATIONS[home.squad.formation];
    const [back, mate] = slots.flatMap((s, i) => (s.pos === "DC" ? [i] : [])) as [number, number];
    const front = slots.findIndex((s) => s.pos === "BU");
    const xi = [...home.xi];
    [xi[back], xi[front]] = [home.xi[front]!, home.xi[back]!];
    const gaps: number[] = [];
    for (let seed = 0; seed < 1500; seed++) {
      const { ratings, score, events } = simulateQuick(setup(seed, { home: { ...home, xi, squad: { ...home.squad, xi: xi.map((c) => c.id) } } }));
      const pair = [xi[back]!.id, xi[mate]!.id];
      // Only what the match gives everyone: neither of the two did anything of note.
      if (score[1] > 0 || events.some((e) => pair.some((id) => JSON.stringify(e).includes(`"${id}"`)))) continue;
      gaps.push(ratings[0][pair[0]!]! - ratings[0][pair[1]!]!);
    }
    expect(gaps.length).toBeGreaterThan(100);
    expect(Math.abs(gaps.reduce((a, b) => a + b, 0) / gaps.length)).toBeLessThan(0.1);
  });

  it("la même carte dans les deux équipes : chacune sa note et son compte", () => {
    const twin = { ...away, xi: [...home.xi], bench: [...home.bench], squad: home.squad };
    let apart = 0;
    for (let seed = 0; seed < 100; seed++) {
      const result = simulateQuick(setup(seed, { away: twin }));
      for (const c of home.xi) {
        expect(result.ratings[0][c.id]).toBeDefined();
        expect(result.ratings[1][c.id]).toBeDefined();
        if (Math.abs(result.ratings[0][c.id]! - result.ratings[1][c.id]!) >= 1) apart++;
      }
    }
    expect(apart).toBeGreaterThan(0);
  });

  it("un penalty manqué est toujours raconté, même après 2 temps forts", () => {
    let told = 0;
    let beyond = 0;
    for (let seed = 0; seed < 3000; seed++) {
      let chances = 0;
      for (const e of simulateQuick(setup(seed)).events) {
        if (e.t === "phase") chances = 0;
        if (e.t !== "chance") continue;
        if (!e.penalty) chances++;
        else {
          told++;
          if (chances >= 2) beyond++;
          expect(e.outcome).not.toBe("contre");
          expect(e.text).toMatch(/penalty/i);
        }
      }
    }
    expect(told).toBeGreaterThan(100);
    expect(beyond).toBeGreaterThan(0);
  });

  it("tactics dit ce que jouent les deux équipes à cet instant", () => {
    const styled = { ...away, style: "contre" as const };
    for (let seed = 0; seed < 30; seed++) {
      const match = new FootMatch(setup(seed, { away: styled, tactics: ["pressing", "equilibre"] }));
      expect(match.tactics).toEqual(["pressing", computerTactic("contre", makeRng(seed).fork("style:away"))]);
    }
  });

  it("aucun choix sans effet : tout choix non neutre change le mode, la tactique ou les joueurs", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 240; seed++) {
      const tactics: MatchSetup["tactics"] = [(["pressing", "equilibre", "contre"] as const)[seed % 3]!, "equilibre"];
      const s = setup(seed, { tactics });
      // The choices made so far, replayed to try each option of the next question.
      const picks: string[] = [];
      const replay = () => {
        const match = new FootMatch(s);
        let asked: Extract<FootEvent, { t: "decision" }> | null = null;
        let i = 0;
        while (!match.done) {
          const last = match.next().at(-1);
          if (last?.t !== "decision") continue;
          if (i === picks.length) {
            asked = last;
            break;
          }
          match.decide(picks[i++]!);
        }
        return { match, asked };
      };
      for (let asked = replay().asked; asked; asked = replay().asked) {
        for (const option of asked.options) {
          seen.add(option.id);
          const { match } = replay();
          const before = match.tactics[0];
          match.decide(option.id);
          const done = match.next().filter((e) => (e.t === "sub" || e.t === "plan") && e.side === "home" && e.min === asked.min);
          if (option.neutral && option.id === "garder") expect(done).toEqual([]);
          if (!option.neutral) expect(done.length, `${seed} ${asked.id} ${option.label}`).toBeGreaterThan(0);
          if (option.id === "contre" || option.id === "presser") {
            expect(before).not.toBe(option.id === "contre" ? "contre" : "pressing");
            expect(match.tactics[0]).toBe(option.id === "contre" ? "contre" : "pressing");
          }
          const sub = done.find((e) => e.t === "sub");
          expect(option.cards).toEqual(sub ? [sub.in, sub.out] : undefined);
        }
        picks.push(asked.options[(seed + picks.length * 2) % 3]!.id);
      }
    }
    for (const id of ["attaque", "ferme", "equilibre", "contre", "presser", "break", "offensif", "defensif", "poste"]) {
      expect([...seen]).toContain(id);
    }
  });

  it("un changement à la 60e dit quand le remplaçant est un cran en dessous", () => {
    const changes = (bench: number) => {
      const mine = { ...home, bench: home.bench.map((c) => ({ ...c, note: bench })) };
      return games(40, { home: mine }).flatMap(({ result }) =>
        decisionsOf(result.events).filter((d) => d.id === "changements")
          .flatMap((d) => d.options.filter((o) => o.id === "offensif" || o.id === "defensif")));
    };
    const weak = changes(55);
    const strong = changes(95);
    expect(weak.length).toBeGreaterThan(0);
    // Out of position, the position is what is said.
    const there = weak.filter((o) => !o.effect.includes("poste"));
    expect(there.length).toBeGreaterThan(0);
    expect(there.every((o) => o.effect === "Plus frais, mais un cran en dessous")).toBe(true);
    expect(strong.some((o) => o.effect.includes("cran"))).toBe(false);
  });

  it("les mots d'un entrant disent son poste : blessure et 60e, gardien compris", () => {
    const met = new Set<string>();
    /** Plays the home side and reads every option that brings someone on, against the place they would take. */
    const read = (mine: MatchSetup["home"], n: number) => {
      for (let seed = 0; seed < n; seed++) {
        const match = new FootMatch(setup(seed, { home: mine }));
        while (!match.done) {
          const last = match.next().at(-1);
          if (last?.t !== "decision") continue;
          // Who stands where is not part of the public face of a match.
          const { slots } = (match as unknown as { teams: [TeamState, TeamState] }).teams[0];
          for (const option of last.options) {
            expect(option.effect.length, option.effect).toBeLessThanOrEqual(60);
            if (!option.cards) continue;
            const [coming, going] = option.cards.map((id) => cat.byId.get(id)!) as [Card, Card];
            const slot = slots.findIndex((p) => p?.card.id === going.id);
            const { pos } = FORMATIONS[mine.squad.formation][slot]!;
            const kind = last.id === "blessure" ? option.id : "heure";
            const said = `${seed} ${kind} ${coming.pos} en ${pos} : ${option.effect}`;
            if (pos === "G" && coming.pos !== "G") {
              met.add(`${kind} dans les buts`);
              expect(option.effect, said).toBe("Pas de gardien : un joueur de champ dans les buts");
            } else if (fit(coming, pos) < 1) {
              met.add(`${kind} hors poste`);
              expect(option.effect, said).toMatch(/pas à son poste/i);
            } else {
              met.add(`${kind} au poste`);
              expect(option.effect, said).not.toMatch(/pas à son poste|buts/i);
              if (option.id === "poste") expect(option.effect, said).toBe("Poste pour poste");
            }
          }
          match.decide(last.options.find((o) => o.neutral)!.id);
        }
      }
    };
    read(home, 3000);
    read({ ...home, bench: home.bench.filter((c) => c.pos !== "G") }, 8000);
    for (const kind of ["poste", "offensif", "defensif", "heure"]) {
      expect([...met]).toEqual(expect.arrayContaining([`${kind} au poste`, `${kind} hors poste`]));
    }
    expect([...met]).toContain("poste dans les buts");
  }, 30_000);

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
        if (d.id === "changements") {
          expect(d.options.map((o) => o.neutral)).toEqual([false, true, false]);
          for (const id of [d.options[0]!.id, d.options[2]!.id]) expect(["attaque", "ferme", "equilibre"]).toContain(id);
        }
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
  }, 30_000);
});
