import { describe, expect, it } from "vitest";
import raw from "../../public/data/cards.json";
import { makeCatalog } from "./cards";
import { CAREER, opponentDeck } from "./career";
import { endTurn, energyOf, energyUsed, HAND_MAX, newMatch, playBlock, slotsOf, standing, TURNS, unitPower, winner, type Match, type Play, type Side } from "./match";
import { aiDeck, aiPlays } from "./matchAi";
import { highlights, mvp } from "./highlights";
import { makeRng } from "./rng";
import type { Card, Level } from "./types";

const cat = makeCatalog(structuredClone(raw as unknown as Card[]));
/** More matches on demand: FUZZ=3000 npx vitest run src/game/fuzz.test.ts */
const N = Number((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.FUZZ ?? 120);

/** What must hold after every turn, whatever the cards, terrains and events. */
function check(m: Match, decks: [number[], number[]], label: string) {
  const uids = m.lanes.flatMap((l) => l.units.map((u) => u.uid));
  expect(new Set(uids).size, `${label}: unique uids`).toBe(uids.length);
  for (const side of [0, 1] as const) {
    const placed = m.lanes.flatMap((l) => l.units.filter((u) => u.side === side).map((u) => u.id));
    expect(new Set(placed).size, `${label}: side ${side} places a card once`).toBe(placed.length);
    expect(placed.every((id) => decks[side].includes(id)), `${label}: side ${side} plays its own cards`).toBe(true);
    expect(placed.some((id) => m.hand[side].some((h) => h.id === id)), `${label}: a placed card left the hand`).toBe(false);
    expect(m.hand[side].length, `${label}: hand size`).toBeLessThanOrEqual(HAND_MAX);
    for (const l of m.lanes) expect(l.units.filter((u) => u.side === side).length, `${label}: places on ${l.tid}`).toBeLessThanOrEqual(slotsOf(l));
  }
  const st = standing(m, cat);
  expect(st.won[0] + st.won[1], `${label}: lanes won`).toBeLessThanOrEqual(3);
  for (const [li, l] of m.lanes.entries())
    for (const u of l.units) {
      const p = unitPower(m, cat, li, u);
      expect(Number.isFinite(p) && p >= 1, `${label}: power of ${cat.byId.get(u.id)!.name} is ${p}`).toBe(true);
    }
}

describe("engine invariants over random matches on the real catalogue", () => {
  it(`${N} matches (all levels, quick and career decks): the rules hold at every turn and every match ends`, () => {
    const rounds = CAREER.flatMap((t) => t.rounds);
    for (let i = 0; i < N; i++) {
      const rng = makeRng(5000 + i);
      const lv = (i % 3) as Level;
      const mine = aiDeck(cat, ((i + 1) % 3) as Level, rng);
      const round = rounds[i % rounds.length];
      const theirs = i % 4 === 0 ? opponentDeck(cat, round, rng) : aiDeck(cat, lv, rng);
      const decks: [number[], number[]] = [mine, theirs];
      let m = newMatch(mine, theirs, rng);
      let turns = 0;
      while (!m.over) {
        const plays: [Play[], Play[]] = [aiPlays(m, cat, 0, ((i + 2) % 3) as Level, rng), aiPlays(m, cat, 1, lv, rng)];
        for (const side of [0, 1] as Side[]) {
          expect(energyUsed(plays[side], cat), `match ${i} turn ${m.turn}: energy`).toBeLessThanOrEqual(energyOf(m, side));
          const staged: Play[] = [];
          for (const p of plays[side]) {
            expect(playBlock(m, cat, side, staged, p.id, p.lane), `match ${i} turn ${m.turn}: the AI's play is legal`).toBeNull();
            staged.push(p);
          }
        }
        const next = endTurn(m, cat, plays, rng);
        // the commentary of a turn never fails either
        for (const h of highlights(m, next, cat)) expect(h.name.length).toBeGreaterThan(0);
        m = next;
        turns++;
        check(m, decks, `match ${i} turn ${turns}`);
      }
      expect(turns, `match ${i}: length`).toBe(TURNS);
      expect([0, 1, -1]).toContain(winner(m, cat));
      for (const side of [0, 1] as Side[]) {
        const best = mvp(m, cat, side);
        if (best) expect(best.power).toBeGreaterThanOrEqual(1);
      }
    }
  }, Math.max(20_000, N * 40));
});
