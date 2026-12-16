import { describe, expect, it } from "vitest";
import raw from "../../public/data/cards.json";
import { makeCatalog } from "./cards";
import { makeRng } from "./rng";
import { CAREER, canPlayRound, isOpen, nextRound, opponentDeck, winRound } from "./career";
import { ensureMissions, matchReport, missionsFor, progressMissions, type MatchReport } from "./missions";
import { newMatch } from "./match";
import type { Card, Save } from "./types";

const cat = makeCatalog(structuredClone(raw as unknown as Card[]));
const blank = (): Save => ({ v: 1, coins: 0, dust: 0, owned: {}, unopened: [], pityEpic: 0, pityMythic: 0, lastDaily: "", deck: [], wins: 0, losses: 0 });

describe("career", () => {
  it("every round gets a 12-card deck that fits its theme", () => {
    const rng = makeRng(3);
    for (const t of CAREER)
      for (const r of t.rounds) {
        const d = opponentDeck(cat, r, rng);
        expect(new Set(d).size, r.name).toBe(12);
        const cs = d.map((id) => cat.byId.get(id)!);
        expect(cs.every((c) => c.rarity <= r.theme.maxRarity)).toBe(true);
        // a themed deck is mostly its theme (small teams are completed by their league)
        const th = r.theme;
        const fit = cs.filter((c) => (!th.team || th.team.includes(c.team)) && (!th.nat || c.nat === th.nat) && (!th.sport || c.sport === th.sport));
        expect(fit.length, r.name).toBeGreaterThanOrEqual(th.team ? 8 : 12);
      }
  });

  it("a small team is completed along the cost curve, counting the cards it already has", () => {
    let id = 1;
    const mk = (team: string, cost: number): Card => ({
      id: id++, name: `c${id}`, sport: "foot", pos: "X", team, rarity: 0, note: 60, cost, stats: { VIT: 60, TEC: 60, PUI: 60 }, ability: null, img: "",
    });
    const mine = Array.from({ length: 5 }, () => mk("Petit club", 1));
    const others = [1, 2, 3, 4, 5, 6].flatMap((cost) => Array.from({ length: 4 }, () => mk("Autres", cost)));
    const small = makeCatalog([...mine, ...others]);
    const round = { id: "x", name: "Petit club", blurb: "", level: 0 as const, coins: 0, theme: { team: ["Petit club"], maxRarity: 4 as const } };
    const deck = opponentDeck(small, round, makeRng(5));
    expect(deck).toHaveLength(12);
    expect(mine.every((c) => deck.includes(c.id))).toBe(true);
    // 5 cheap cards already there: the 7 others fill the curve from cost 2 upwards (3 of cost 2, 3 of cost 3, 1 of cost 4)
    const added = deck.filter((d) => !mine.some((c) => c.id === d)).map((d) => small.byId.get(d)!.cost).sort();
    expect(added).toEqual([2, 2, 2, 3, 3, 3, 4]);
  });

  it("rounds open in order, tournaments one after the other", () => {
    let s = blank();
    expect(isOpen(s, 0) && !isOpen(s, 1)).toBe(true);
    expect(canPlayRound(s, "quartier-1")).toBe(true);
    expect(canPlayRound(s, "quartier-2")).toBe(false);
    expect(nextRound(s)?.id).toBe("quartier-1");
    for (const id of ["quartier-1", "quartier-2", "quartier-3"]) s = winRound(s, id).save;
    expect(isOpen(s, 1)).toBe(true);
    expect(nextRound(s)?.id).toBe("nations-1");
  });

  it("first wins pay: coins per round, the tournament's packs on the final, never twice", () => {
    let s = blank();
    const a = winRound(s, "quartier-1");
    expect(a.coins).toBe(CAREER[0].rounds[0].coins);
    expect(a.packs).toEqual([]);
    s = a.save;
    expect(winRound(s, "quartier-1").coins).toBe(0);
    s = winRound(s, "quartier-2").save;
    const f = winRound(s, "quartier-3");
    expect(f.packs).toEqual(CAREER[0].prize);
    expect(f.save.unopened).toHaveLength(CAREER[0].prize.length);
    expect(f.tournament?.id).toBe("quartier");
  });
});

describe("missions", () => {
  const report = (o: Partial<MatchReport>): MatchReport => ({
    result: "win", level: 1, careerWin: false, lanesWon: 2, placed: { foot: 0, basket: 0, mma: 0, catch: 0 }, bigCard: false, homeLaneWon: false, statLaneWon: false, bestLane: 0, ...o,
  });

  it("three different missions a day, the same all day, new ones the next day", () => {
    const a = missionsFor("2026-12-16");
    expect(a.list).toHaveLength(3);
    expect(new Set(a.list.map((m) => m.id)).size).toBe(3);
    expect(missionsFor("2026-12-16")).toEqual(a);
    const s = ensureMissions(blank(), "2026-12-16");
    expect(ensureMissions(s, "2026-12-16")).toBe(s);
    expect(ensureMissions(s, "2026-12-17").missions!.day).toBe("2026-12-17");
  });

  it("missions that can't be read (unknown mission, wrong shape) are replaced by today's", () => {
    const today = missionsFor("2026-12-16");
    const odd = [
      { ...today, list: [{ id: "removed-mission", prog: 0, done: false }] },
      { ...today, list: [] },
      { ...today, list: [{ ...today.list[0], prog: "2" }] },
      { day: "2026-12-16", list: "no", bonus: false },
      { ...today, list: today.list.map((m) => (m.sport ? { ...m, sport: "golf" } : m)) },
    ];
    for (const m of odd) {
      const s = ensureMissions({ ...blank(), missions: m as never }, "2026-12-16");
      expect(s.missions).toEqual(today);
    }
  });

  it("pays each mission once, and a pack when all three are done", () => {
    let s = ensureMissions(blank(), "2026-12-16");
    // a match that does everything
    const all = report({
      lanesWon: 3, careerWin: true, bigCard: true, homeLaneWon: true, statLaneWon: true, bestLane: 300, level: 2,
      placed: { foot: 3, basket: 3, mma: 3, catch: 3 },
    });
    let coins = 0;
    for (let i = 0; i < 3; i++) {
      const r = progressMissions(s, all, "2026-12-16");
      coins += r.done.reduce((a, d) => a + d.coins, 0);
      s = r.save;
    }
    expect(s.missions!.list.every((m) => m.done)).toBe(true);
    expect(s.coins).toBe(coins);
    expect(s.unopened).toHaveLength(1);
    const again = progressMissions(s, all, "2026-12-16");
    expect(again.done).toEqual([]);
    expect(again.pack).toBe(false);
  });

  it("'stat' counts a VIT/TEC/PUI terrain won with a card whose best stat is the terrain's, not a ★ one", () => {
    const base = { sport: "foot" as const, pos: "X", rarity: 0 as const, cost: 1, ability: null, img: "" };
    const sprinter: Card = { ...base, id: 1, name: "a", team: "A", note: 60, stats: { VIT: 80, TEC: 60, PUI: 50 } };
    const other: Card = { ...base, id: 2, name: "b", team: "B", note: 60, stats: { VIT: 50, TEC: 60, PUI: 80 } };
    const c2 = makeCatalog([sprinter, other]);
    const at = (tid: string, id: number) => {
      const m = newMatch([], [], makeRng(1), [tid, "vestiaire", "vestiaire"]);
      m.twists = [];
      m.lanes.forEach((l) => (l.revealed = true));
      m.lanes[0].units.push({ uid: 1, id, side: 0, turn: 1, mod: 0 });
      return matchReport(m, c2, "win", 1, false).statLaneWon;
    };
    expect(at("vague", sprinter.id)).toBe(true); // VIT terrain, VIT specialist
    expect(at("vague", other.id)).toBe(false); // VIT terrain, PUI specialist
    expect(at("derby", sprinter.id)).toBe(false); // ★ terrain
  });

  it("a loss only moves 'play' missions", () => {
    const s = ensureMissions(blank(), "2026-12-16");
    const r = progressMissions(s, report({ result: "loss", lanesWon: 0 }), "2026-12-16");
    for (const m of r.save.missions!.list) expect(m.prog).toBe(m.id === "play3" ? 1 : 0);
  });
});
