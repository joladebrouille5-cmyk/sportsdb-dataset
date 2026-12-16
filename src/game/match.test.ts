import { describe, expect, it } from "vitest";
import { makeCatalog } from "./cards";
import { applyPlays, canPlay, endTurn, newMatch, pw, standing, unitPower, winner, type Match, type Play } from "./match";
import { aiDeck, aiPlays } from "./matchAi";
import { autoDeck } from "./deck";
import { assignAbility } from "./abilities";
import { makeRng } from "./rng";
import { fixtureCatalog } from "./fixture";
import type { Card, Rarity, Sport, Stats } from "./types";

let nid = 1;
const mk = (o: Partial<Card> & { stats?: Stats }): Card => ({
  id: nid++, pid: "p", name: `c${nid}`, sport: "foot", pos: "X", team: `T${nid}`, rarity: 0, cost: 1, stats: [60, 60, 60, 60], img: "", ...o,
});

/** A match with fixed terrains and given hands, turn set as needed. */
function setup(cards: Card[], hand0: number[], hand1: number[], tids = ["vague", "vague", "vague"], turn = 6): { m: Match; cat: ReturnType<typeof makeCatalog> } {
  const cat = makeCatalog(cards);
  const m = newMatch([], [], makeRng(1), tids);
  m.lanes.forEach((l) => (l.revealed = true));
  m.turn = turn;
  m.hand = [hand0.map((id) => ({ id, mod: 0 })), hand1.map((id) => ({ id, mod: 0 }))];
  return { m, cat };
}

describe("power", () => {
  it("pw grows with the stat", () => {
    expect(pw(38)).toBe(2);
    expect(pw(91)).toBe(11);
    expect(pw(99)).toBeGreaterThan(pw(91));
    expect(pw(10)).toBe(1);
  });

  it("terrain stat, sport affinity and club/nationality bonuses", () => {
    const a = mk({ stats: [91, 38, 38, 38] }), b = mk({ sport: "basket", stats: [91, 38, 38, 38] });
    const { m, cat } = setup([a, b], [a.id, b.id], [], ["pluie", "vague", "vague"]); // pluie: foot, VIT, VIT>=85 -3
    const x = applyPlays(m, cat, 0, [{ id: a.id, lane: 0 }, { id: b.id, lane: 1 }]);
    expect(unitPower(x, cat, 0, x.lanes[0].units[0])).toBe(11 + 2 - 3);
    expect(unitPower(x, cat, 1, x.lanes[1].units[0])).toBe(11);

    const c = mk({ team: "Club", nat: "France" }), d = mk({ team: "Club", nat: "France" });
    const s2 = setup([c, d], [c.id, d.id], []);
    const y = applyPlays(s2.m, s2.cat, 0, [{ id: c.id, lane: 0 }, { id: d.id, lane: 0 }]);
    expect(unitPower(y, s2.cat, 0, y.lanes[0].units[0])).toBe(pw(60) + 2 + 1);
  });

  it("Buteur counts only alone, Mur lowers enemy cards", () => {
    const but = mk({ rarity: 2 as Rarity, cost: 5 });
    const mate = mk({});
    const mur = mk({ rarity: 2 as Rarity });
    const { m, cat } = setup([but, mate, mur], [but.id, mate.id], [mur.id]);
    // makeCatalog assigns abilities; force the ones under test afterwards
    but.ab = { k: "buteur", v: 3, name: "Buteur" };
    mur.ab = { k: "mur", v: 1, name: "Mur" };
    let x = applyPlays(m, cat, 0, [{ id: but.id, lane: 0 }]);
    const base = pw(65); // Rare: +5 on every stat
    expect(unitPower(x, cat, 0, x.lanes[0].units[0])).toBe(base + 3);
    x = applyPlays(x, cat, 1, [{ id: mur.id, lane: 0 }]);
    expect(unitPower(x, cat, 0, x.lanes[0].units[0])).toBe(base + 3 - 1);
    x = applyPlays(x, cat, 0, [{ id: mate.id, lane: 0 }]);
    expect(unitPower(x, cat, 0, x.lanes[0].units[0])).toBe(base - 1);
  });

  it("K.-O. destroys the weakest enemy card of the lane", () => {
    const ko = mk({ rarity: 3 as Rarity, sport: "mma" });
    const weak = mk({ stats: [40, 40, 40, 40] }), strong = mk({ stats: [90, 90, 90, 90] });
    const { m, cat } = setup([ko, weak, strong], [ko.id], [weak.id, strong.id]);
    cat.byId.get(ko.id)!.ab = { k: "ko", v: 1, name: "K.-O." };
    let x = applyPlays(m, cat, 1, [{ id: weak.id, lane: 0 }, { id: strong.id, lane: 0 }]);
    x = applyPlays(x, cat, 0, [{ id: ko.id, lane: 0 }]);
    expect(x.lanes[0].units.map((u) => u.id)).toEqual([strong.id, ko.id]);
    expect(x.events.some((e) => e.kind === "destroy")).toBe(true);
  });
});

describe("rules", () => {
  it("energy, slots, Octogone and Vestiaire limits", () => {
    const cs = Array.from({ length: 6 }, () => mk({ cost: 1 }));
    const big = mk({ cost: 5 });
    const { m, cat } = setup([...cs, big], [...cs.map((c) => c.id), big.id], [], ["vague", "octogone", "vestiaire"], 5);
    expect(canPlay(m, cat, 0, [], big.id, 0)).toBe(true);
    expect(canPlay(m, cat, 0, [{ id: cs[0].id, lane: 0 }], big.id, 0)).toBe(false); // 6 > 5 energy
    const two: Play[] = [{ id: cs[0].id, lane: 1 }, { id: cs[1].id, lane: 1 }];
    expect(canPlay(m, cat, 0, two, cs[2].id, 1)).toBe(false); // Octogone: 2 places
    expect(canPlay(m, cat, 0, [], cs[2].id, 2)).toBe(false); // Vestiaire closed after turn 4
    const four: Play[] = cs.slice(0, 4).map((c) => ({ id: c.id, lane: 0 }));
    expect(canPlay({ ...m, turn: 6 }, cat, 0, four, cs[4].id, 0)).toBe(false); // 4 places
  });

  it("a whole game: 6 turns, terrains revealed on turns 1-3, a result", () => {
    const cat = fixtureCatalog();
    const rng = makeRng(5);
    const d0 = aiDeck(cat, 1, rng), d1 = aiDeck(cat, 2, rng);
    let m = newMatch(d0, d1, rng);
    expect(m.turn).toBe(1);
    expect(m.hand[0]).toHaveLength(4);
    expect(m.lanes.map((l) => l.revealed)).toEqual([true, false, false]);
    while (!m.over) {
      const p0 = aiPlays(m, cat, 0, 1, rng), p1 = aiPlays(m, cat, 1, 2, rng);
      m = endTurn(m, cat, [p0, p1], rng);
      if (m.turn === 3 && !m.over) expect(m.lanes.every((l) => l.revealed)).toBe(true);
    }
    expect(m.turn).toBe(6);
    expect([0, 1, -1]).toContain(winner(m, cat));
    const st = standing(m, cat);
    expect(st.won[0] + st.won[1]).toBeLessThanOrEqual(3);
  });
});

describe("decks & abilities", () => {
  it("autoDeck: 12 distinct cards from the given ones", () => {
    const cat = fixtureCatalog();
    const cards = cat.cards.slice(0, 40);
    const d = autoDeck(cards);
    expect(d).toHaveLength(12);
    expect(new Set(d).size).toBe(12);
    d.forEach((id) => expect(cards.some((c) => c.id === id)).toBe(true));
  });

  it("abilities: none below Rare, deterministic, Mythique gets its sport signature", () => {
    const c = mk({ rarity: 0 });
    expect(assignAbility(c)).toBeUndefined();
    const r = mk({ rarity: 2 as Rarity, pos: "Avant-centre" });
    expect(assignAbility(r)).toEqual(assignAbility(r));
    const sig: Record<Sport, string> = { foot: "legende", basket: "icone", mma: "soumission", catch: "pressing" };
    (Object.keys(sig) as Sport[]).forEach((sport) => expect(assignAbility(mk({ rarity: 4 as Rarity, sport }))!.k).toBe(sig[sport]));
  });
});
