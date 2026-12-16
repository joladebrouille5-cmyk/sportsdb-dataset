import { describe, expect, it } from "vitest";
import { makeCatalog } from "./cards";
import { AFFINITY, applyPlays, axisBonus, canPlay, notePower, endTurn, newMatch, standing, unitPower, winner, type Match, type Play } from "./match";
import { aiDeck, aiPlays } from "./matchAi";
import { autoDeck } from "./deck";
import { parseAbility } from "./abilities";
import { makeRng } from "./rng";
import { fixtureCatalog } from "./fixture";
import type { Card, CardAbility } from "./types";

let nid = 1;
const ab = (name: string, text: string): CardAbility => ({ name, text });
const mk = (o: Partial<Card>): Card => ({
  id: nid++, name: `c${nid}`, sport: "foot", pos: "X", team: `T${nid}`, rarity: 0, note: 60, cost: 1,
  stats: { VIT: 60, TEC: 60, PUI: 60 }, ability: null, img: "", ...o,
});

/** A match with fixed terrains and given hands, turn set as needed. */
function setup(cards: Card[], hand0: number[], hand1: number[], tids = ["vestiaire", "vestiaire", "vestiaire"], turn = 4): { m: Match; cat: ReturnType<typeof makeCatalog> } {
  const cat = makeCatalog(cards);
  const m = newMatch([], [], makeRng(1), tids);
  m.lanes.forEach((l) => (l.revealed = true));
  m.turn = turn;
  m.hand = [hand0.map((id) => ({ id, mod: 0 })), hand1.map((id) => ({ id, mod: 0 }))];
  return { m, cat };
}
const power = (m: Match, cat: ReturnType<typeof makeCatalog>, li: number, i = 0) => unitPower(m, cat, li, m.lanes[li].units[i]);

describe("power", () => {
  it("base = note − 48; typed terrain adds max(0, stat − note), rounded", () => {
    const c = mk({ note: 70, stats: { VIT: 88.6, TEC: 50, PUI: 70 } });
    expect(axisBonus(c, "VIT")).toBe(19);
    expect(axisBonus(c, "TEC")).toBe(0);
    expect(axisBonus(c, "★")).toBe(0);
    expect(notePower(c)).toBe(22);
    expect(notePower(mk({ note: 45 }))).toBe(1); // minimum 1
  });

  it("a card's power never drops below 1", () => {
    const weak = mk({ note: 46 }), mur = mk({ ability: ab("Mur", "Les adverses ici ont −2.") });
    const s = setup([weak, mur], [weak.id], [mur.id], ["vestiaire", "vestiaire", "vestiaire"]);
    let x = applyPlays(s.m, s.cat, 0, [{ id: weak.id, lane: 0 }]);
    expect(power(x, s.cat, 0)).toBe(1);
    x = applyPlays(x, s.cat, 1, [{ id: mur.id, lane: 0 }]);
    expect(power(x, s.cat, 0, 0)).toBe(1);
  });

  it("terrain axis, sport affinity and club/nationality bonuses", () => {
    // vague: VIT, no sport · vestiaire: ★ · pluie: foot, VIT, VIT ≥ 85 −3
    const a = mk({ note: 70, stats: { VIT: 90, TEC: 60, PUI: 60 } }), b = mk({ note: 70, stats: { VIT: 90, TEC: 60, PUI: 60 } });
    const s = setup([a, b], [a.id, b.id], [], ["pluie", "vague", "vestiaire"]);
    const x = applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }, { id: b.id, lane: 2 }]);
    expect(power(x, s.cat, 0)).toBe(22 + 20 + AFFINITY - 3);
    expect(power(x, s.cat, 2)).toBe(22);

    const c = mk({ team: "Club", nat: "France" }), d = mk({ team: "Club", nat: "France" });
    const s2 = setup([c, d], [c.id, d.id], []);
    const y = applyPlays(s2.m, s2.cat, 0, [{ id: c.id, lane: 0 }, { id: d.id, lane: 0 }]);
    expect(power(y, s2.cat, 0)).toBe(12 + 2 + 1);
  });

  it("a hidden terrain counts the note only", () => {
    const a = mk({ note: 70, stats: { VIT: 95, TEC: 95, PUI: 95 } });
    const s = setup([a], [a.id], [], ["vague", "vague", "vague"]);
    s.m.lanes[0].revealed = false;
    expect(power(applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }]), s.cat, 0)).toBe(22);
  });
});

describe("abilities from cards-v2.json", () => {
  it("parses every ability name and its value", () => {
    const p = (name: string, text: string) => parseAbility(mk({ ability: ab(name, text) }));
    expect(p("Régulier", "+1 si posée au tour 1 ou 2.")).toMatchObject({ k: "regulier", v: 1 });
    expect(p("Endurant", "+1 au dernier tour.")).toMatchObject({ k: "endurant", v: 1 });
    expect(p("Sprinteur", "+3 si c’est ta 1re carte ici.")).toMatchObject({ k: "sprinteur", v: 3 });
    expect(p("Mur", "Les adverses ici ont −2.")).toMatchObject({ k: "mur", v: 2 });
    expect(p("Intimidation", "Les adverses ici ont −3.")).toMatchObject({ k: "mur", v: 3 });
    expect(p("Meneur", "Tes autres cartes ici +2.")).toMatchObject({ k: "meneur", v: 2 });
    expect(p("Capitaine", "Tes cartes du même sport ici +2.")).toMatchObject({ k: "capitaine", v: 2 });
    expect(p("Clutch", "+4 si tu perds ce terrain.")).toMatchObject({ k: "clutch", v: 4 });
    expect(p("Ballon d’or", "Toutes tes cartes +1.")).toMatchObject({ k: "ballondor", v: 1 });
    expect(p("Légende", "+5 ici, tes autres terrains +1.")).toMatchObject({ k: "legende", v: 5, w: 1 });
    expect(parseAbility(mk({}))).toBeUndefined();
  });

  it("Sprinteur, Mur and Meneur on one terrain", () => {
    const spr = mk({ ability: ab("Sprinteur", "+3 si c’est ta 1re carte ici.") });
    const men = mk({ ability: ab("Meneur", "Tes autres cartes ici +2.") });
    const mur = mk({ ability: ab("Mur", "Les adverses ici ont −2.") });
    const { m, cat } = setup([spr, men, mur], [spr.id, men.id], [mur.id]);
    let x = applyPlays(m, cat, 0, [{ id: spr.id, lane: 0 }, { id: men.id, lane: 0 }]);
    expect(power(x, cat, 0, 0)).toBe(12 + 3 + 2);
    expect(power(x, cat, 0, 1)).toBe(12);
    x = applyPlays(x, cat, 1, [{ id: mur.id, lane: 0 }]);
    expect(power(x, cat, 0, 0)).toBe(12 + 3 + 2 - 2);
  });

  it("Clutch only while losing the terrain; Légende and Ballon d'or reach other terrains", () => {
    const clu = mk({ note: 50, ability: ab("Clutch", "+4 si tu perds ce terrain.") });
    const big = mk({ note: 52 }), small = mk({ note: 40 });
    const s = setup([clu, big, small], [clu.id], [big.id, small.id]);
    let x = applyPlays(s.m, s.cat, 0, [{ id: clu.id, lane: 0 }]);
    expect(power(x, s.cat, 0)).toBe(2);
    x = applyPlays(x, s.cat, 1, [{ id: big.id, lane: 0 }]);
    expect(power(x, s.cat, 0, 0)).toBe(6);

    const leg = mk({ ability: ab("Légende", "+5 ici, tes autres terrains +1.") });
    const bdo = mk({ ability: ab("Ballon d’or", "Toutes tes cartes +1.") });
    const a = mk({}), b = mk({});
    const t = setup([leg, bdo, a, b], [leg.id, bdo.id, a.id, b.id], []);
    const y = applyPlays(t.m, t.cat, 0, [{ id: leg.id, lane: 0 }, { id: a.id, lane: 0 }, { id: b.id, lane: 1 }, { id: bdo.id, lane: 2 }]);
    expect(power(y, t.cat, 0, 0)).toBe(12 + 5 + 1); // Légende itself + Ballon d'or
    expect(power(y, t.cat, 0, 1)).toBe(12 + 1); // same terrain as Légende: Ballon d'or only
    expect(power(y, t.cat, 1)).toBe(12 + 1 + 1);
    expect(power(y, t.cat, 2)).toBe(12 + 1 + 1); // Ballon d'or counts for itself too
  });

  it("Régulier on turns 1-2, Endurant on the last turn, none on Match sans règles", () => {
    const reg = mk({ ability: ab("Régulier", "+1 si posée au tour 1 ou 2.") });
    const end = mk({ ability: ab("Endurant", "+1 au dernier tour.") });
    const s = setup([reg, end], [reg.id, end.id], [], ["vestiaire", "vestiaire", "sansregles"], 2);
    let x = applyPlays(s.m, s.cat, 0, [{ id: reg.id, lane: 0 }, { id: end.id, lane: 1 }]);
    expect(power(x, s.cat, 0)).toBe(13);
    expect(power(x, s.cat, 1)).toBe(12);
    x = { ...x, turn: 6 };
    expect(power(x, s.cat, 1)).toBe(13);
    const r2 = mk({ ability: ab("Régulier", "+1 si posée au tour 1 ou 2.") });
    const s2 = setup([r2], [r2.id], [], ["vestiaire", "vestiaire", "sansregles"], 1);
    const z = applyPlays(s2.m, s2.cat, 0, [{ id: r2.id, lane: 2 }]);
    expect(power(z, s2.cat, 2)).toBe(notePower(r2) + axisBonus(r2, "PUI"));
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

  it("a cost-6 card is playable on turn 6 only", () => {
    const six = mk({ cost: 6 });
    const { m, cat } = setup([six], [six.id], [], ["vague", "vague", "vague"], 5);
    expect(canPlay(m, cat, 0, [], six.id, 0)).toBe(false);
    expect(canPlay({ ...m, turn: 6 }, cat, 0, [], six.id, 0)).toBe(true);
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

describe("decks", () => {
  it("autoDeck: 12 distinct cards from the given ones, follows the 1-6 cost curve when it can", () => {
    const cat = fixtureCatalog();
    const d = autoDeck(cat.cards);
    expect(d).toHaveLength(12);
    expect(new Set(d).size).toBe(12);
    const costs = d.map((id) => cat.byId.get(id)!.cost);
    expect(costs.filter((c) => c === 6)).toHaveLength(1);
    const cards = cat.cards.slice(0, 40);
    autoDeck(cards).forEach((id) => expect(cards.some((c) => c.id === id)).toBe(true));
  });
});
