import { describe, expect, it } from "vitest";
import { applyRound, compare, duelResult, isOver, resolveRound, startDuel } from "./duel";
import { aiTeam } from "./ai";
import { fixtureCatalog } from "./fixture";
import { makeRng } from "./rng";
import { TEAM_BUDGET } from "./constants";
import type { Card, Rarity, Stats } from "./types";

const mk = (id: number, stats: Stats, rarity: Rarity = 0): Card =>
  ({ id, pid: "", name: "", sport: "foot", pos: "", team: "", rarity, cost: 1, stats, img: "" });

describe("duel engine", () => {
  it("compare: stat, then sum, then tie", () => {
    expect(compare(mk(1, [60, 50, 50, 50]), mk(2, [50, 90, 90, 90]), 0)).toBe(1);
    expect(compare(mk(1, [50, 50, 50, 60]), mk(2, [50, 50, 50, 50]), 0)).toBe(1);
    expect(compare(mk(1, [50, 50, 50, 50]), mk(2, [50, 50, 50, 50]), 0)).toBe(0);
  });

  it("rarity bonus counts: a Rare at 50 beats a Commun at 54", () => {
    expect(compare(mk(1, [50, 40, 40, 40], 2), mk(2, [54, 40, 40, 40]), 0)).toBe(1);
  });

  it("Joker: a non-leading Mythique changes the stat and wins", () => {
    const lead = mk(1, [90, 50, 50, 50]);
    const myth = mk(2, [60, 50, 50, 95], 4);
    expect(resolveRound({ lead, other: myth, leadStat: 0 }).winner).toBe("lead");
    const r = resolveRound({ lead, other: myth, leadStat: 0, jokerStat: 3 });
    expect(r).toMatchObject({ winner: "other", stat: 3, joker: true });
  });

  it("Mythique vs Mythique: no Joker", () => {
    const r = resolveRound({ lead: mk(1, [90, 50, 50, 50], 4), other: mk(2, [60, 50, 50, 95], 4), leadStat: 0, jokerStat: 3 });
    expect(r).toMatchObject({ winner: "lead", joker: false });
  });

  it("Relance: the losing Épique re-compares on another stat; not for other rarities", () => {
    const lead = mk(1, [90, 50, 50, 50]);
    const epic = mk(2, [60, 50, 50, 95], 3);
    expect(resolveRound({ lead, other: epic, leadStat: 0, relanceStat: 3 })).toMatchObject({ winner: "other", relance: true, firstWinner: "lead" });
    expect(resolveRound({ lead, other: epic, leadStat: 0, relanceStat: 0 }).relance).toBe(false);
    const rare = mk(3, [60, 50, 50, 95], 2);
    expect(resolveRound({ lead, other: rare, leadStat: 0, relanceStat: 3 })).toMatchObject({ winner: "lead", relance: false });
  });

  it("Joker then Relance: the Épique leader can answer a Joker, final", () => {
    const lead = mk(1, [99, 99, 50, 50], 3);
    const myth = mk(2, [60, 50, 50, 95], 4);
    const r = resolveRound({ lead, other: myth, leadStat: 0, jokerStat: 3, relanceStat: 1 });
    expect(r).toMatchObject({ joker: true, relance: true, winner: "lead", stat: 1 });
  });

  it("relance is consumed once per side, scores and end conditions", () => {
    const a = [1, 2, 3, 4, 5], b = [6, 7, 8, 9, 10];
    let st = startDuel(a, b, 1);
    const lose = { winner: "lead", stat: 0, firstWinner: "other", firstStat: 1, joker: false, relance: true } as const;
    st = applyRound(st, 1, 6, lose); // player leads, first lost, relance used by player
    expect(st.relanceUsed).toEqual({ player: true, ai: false });
    expect(st.score).toEqual({ player: 1, ai: 0 });
    const tie = { winner: "none", stat: 0, firstWinner: "none", firstStat: 0, joker: false, relance: false } as const;
    st = applyRound(st, 2, 7, tie);
    st = applyRound(st, 3, 8, { ...tie, winner: "lead", firstWinner: "lead" }); // round 2: player leads again
    st = applyRound(st, 4, 9, { ...tie, winner: "lead", firstWinner: "lead" }); // round 3: ai leads -> ai wins
    expect(st.score).toEqual({ player: 2, ai: 1 });
    expect(isOver(st)).toBe(false);
    st = applyRound(st, 5, 10, { ...tie, winner: "lead", firstWinner: "lead" }); // round 4: player leads
    expect(isOver(st)).toBe(true);
    expect(duelResult(st)).toBe("win");
    const draw = applyRound(applyRound(startDuel(a, b, 0), 1, 6, tie), 2, 7, tie);
    expect(duelResult(draw)).toBe("draw");
  });
});

describe("AI team", () => {
  it("is always valid for all levels", () => {
    const cat = fixtureCatalog();
    const rng = makeRng(7);
    for (const level of [0, 1, 2] as const)
      for (let i = 0; i < 30; i++) {
        const t = aiTeam(cat, level, rng);
        expect(t).toHaveLength(5);
        expect(new Set(t.map((c) => c.id)).size).toBe(5);
        expect(t.reduce((s, c) => s + c.cost, 0)).toBeLessThanOrEqual(TEAM_BUDGET);
        if (level === 0) t.forEach((c) => expect(c.rarity).toBeLessThanOrEqual(1));
        if (level === 1) t.forEach((c) => expect(c.rarity).toBeLessThanOrEqual(2));
      }
  });
});
