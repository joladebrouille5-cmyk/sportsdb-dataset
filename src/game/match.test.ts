import { describe, expect, it } from "vitest";
import { makeCatalog } from "./cards";
import { AFFINITY, applyPlays, axisOf, baseOf, breakdownText, canPlay, capacityOf, endTurn, energyOf, newMatch, playBlock, previewBreakdown, specialty, standing, unitBreakdown, unitPower, winner, type Match, type Play } from "./match";
import { CARTON, drawTwists, OLA, TWIST_BY_ID } from "./twists";
import { DUO, RIVAL } from "./links";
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
  m.twists = [];
  m.lanes.forEach((l) => (l.revealed = true));
  m.turn = turn;
  m.hand = [hand0.map((id) => ({ id, mod: 0 })), hand1.map((id) => ({ id, mod: 0 }))];
  return { m, cat };
}
const power = (m: Match, cat: ReturnType<typeof makeCatalog>, li: number, i = 0) => unitPower(m, cat, li, m.lanes[li].units[i]);

describe("power", () => {
  it("a VIT/TEC/PUI terrain plays each card on that stat; a ★ or hidden terrain on its note", () => {
    const c = mk({ note: 70, stats: { VIT: 88, TEC: 50, PUI: 71 } });
    const s = setup([c], [c.id], [], ["vague", "formation", "vestiaire"]); // VIT, TEC, ★
    expect(s.m.lanes.map(axisOf)).toEqual(["VIT", "TEC", undefined]);
    expect(baseOf(c, s.m.lanes[0])).toEqual({ label: "VIT", v: 88 });
    expect(baseOf(c, s.m.lanes[1])).toEqual({ label: "TEC", v: 50 });
    expect(baseOf(c, s.m.lanes[2])).toEqual({ label: "Note", v: 70 });
    s.m.lanes[0].revealed = false;
    expect(axisOf(s.m.lanes[0])).toBeUndefined();
    expect(baseOf(c, s.m.lanes[0])).toEqual({ label: "Note", v: 70 });
    expect(specialty(c)).toBe("VIT");
    expect(specialty(mk({ stats: { VIT: 60, TEC: 70, PUI: 70 } }))).toBe("TEC"); // ties: VIT, then TEC
  });

  it("the same card is strong where its stat is high and weak where it is low", () => {
    const sprinter = mk({ note: 70, stats: { VIT: 85, TEC: 66, PUI: 59 } });
    const s = setup([sprinter], [sprinter.id], [], ["vague", "formation", "octogone"]); // VIT, TEC (Communes +3), PUI
    const at = (li: number) => previewBreakdown(s.m, s.cat, 0, [], sprinter.id, li)!.total;
    expect([at(0), at(1), at(2)]).toEqual([85, 66 + 3, 59]);
  });

  it("the breakdown adds up to the power and reads in one line", () => {
    const a = mk({ note: 54, stats: { VIT: 80, TEC: 60, PUI: 60 }, cost: 1 }), b = mk({ note: 60, team: a.team });
    const s = setup([a, b], [a.id, b.id], [], ["synth", "vestiaire", "vestiaire"]); // foot, TEC, cost 1-2 : +2
    const x = applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }, { id: b.id, lane: 0 }]);
    const bd = unitBreakdown(x, s.cat, 0, x.lanes[0].units[0]);
    expect(bd.total).toBe(unitPower(x, s.cat, 0, x.lanes[0].units[0]));
    expect(bd.total).toBe(60 + AFFINITY + 2 + 2); // synth is a TEC terrain: a plays on its TEC (60)
    expect(breakdownText(bd)).toBe(`TEC 60 +${AFFINITY} sport +2 club +2 terrain = ${60 + AFFINITY + 4}`);
    const v = { ...x, lanes: x.lanes.map((l, i) => (i === 0 ? { ...l, tid: "vestiaire" } : l)) };
    expect(breakdownText(unitBreakdown(v, s.cat, 0, v.lanes[0].units[0]))).toBe("Note 54 +2 club = 56");
  });

  it("hidden terrains promise no number; revealed ones preview the exact power", () => {
    const a = mk({ note: 70 });
    const s = setup([a], [a.id], [], ["pluie", "vague", "vestiaire"]);
    s.m.lanes[1].revealed = false;
    expect(previewBreakdown(s.m, s.cat, 0, [], a.id, 1)).toBeNull();
    expect(previewBreakdown(s.m, s.cat, 0, [], a.id, 0)!.total).toBe(60 + AFFINITY); // pluie: foot, VIT (60)
  });

  it("terrain axis, sport affinity and club/nationality bonuses", () => {
    // vague: VIT, no sport · vestiaire: ★ · pluie: foot, VIT, VIT ≥ 85 −3
    const a = mk({ note: 70, stats: { VIT: 90, TEC: 60, PUI: 60 } }), b = mk({ note: 70, stats: { VIT: 90, TEC: 60, PUI: 60 } });
    const s = setup([a, b], [a.id, b.id], [], ["pluie", "vague", "vestiaire"]);
    const x = applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }, { id: b.id, lane: 2 }]);
    expect(power(x, s.cat, 0)).toBe(90 + AFFINITY - 3); // its VIT, +3 foot, −3 for VIT ≥ 85 in the rain
    expect(power(x, s.cat, 2)).toBe(70);

    const c = mk({ team: "Club", nat: "France" }), d = mk({ team: "Club", nat: "France" });
    const s2 = setup([c, d], [c.id, d.id], []);
    const y = applyPlays(s2.m, s2.cat, 0, [{ id: c.id, lane: 0 }, { id: d.id, lane: 0 }]);
    expect(power(y, s2.cat, 0)).toBe(60 + 2 + 1);
  });

  it("a hidden terrain counts the note only", () => {
    const a = mk({ note: 70, stats: { VIT: 95, TEC: 95, PUI: 95 } });
    const s = setup([a], [a.id], [], ["vague", "vague", "vague"]);
    s.m.lanes[0].revealed = false;
    expect(power(applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }]), s.cat, 0)).toBe(70);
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
    expect(power(x, cat, 0, 0)).toBe(60 + 3 + 2);
    expect(power(x, cat, 0, 1)).toBe(60);
    x = applyPlays(x, cat, 1, [{ id: mur.id, lane: 0 }]);
    expect(power(x, cat, 0, 0)).toBe(60 + 3 + 2 - 2);
  });

  it("Clutch only while losing the terrain; Légende and Ballon d'or reach other terrains", () => {
    const clu = mk({ note: 50, ability: ab("Clutch", "+4 si tu perds ce terrain.") });
    const big = mk({ note: 52 }), small = mk({ note: 40 });
    const s = setup([clu, big, small], [clu.id], [big.id, small.id]);
    let x = applyPlays(s.m, s.cat, 0, [{ id: clu.id, lane: 0 }]);
    expect(power(x, s.cat, 0)).toBe(50);
    x = applyPlays(x, s.cat, 1, [{ id: big.id, lane: 0 }]);
    expect(power(x, s.cat, 0, 0)).toBe(54);

    const leg = mk({ ability: ab("Légende", "+5 ici, tes autres terrains +1.") });
    const bdo = mk({ ability: ab("Ballon d’or", "Toutes tes cartes +1.") });
    const a = mk({}), b = mk({});
    const t = setup([leg, bdo, a, b], [leg.id, bdo.id, a.id, b.id], []);
    const y = applyPlays(t.m, t.cat, 0, [{ id: leg.id, lane: 0 }, { id: a.id, lane: 0 }, { id: b.id, lane: 1 }, { id: bdo.id, lane: 2 }]);
    expect(power(y, t.cat, 0, 0)).toBe(60 + 5 + 1); // Légende itself + Ballon d'or
    expect(power(y, t.cat, 0, 1)).toBe(60 + 1); // same terrain as Légende: Ballon d'or only
    expect(power(y, t.cat, 1)).toBe(60 + 1 + 1);
    expect(power(y, t.cat, 2)).toBe(60 + 1 + 1); // Ballon d'or counts for itself too
  });

  it("Régulier on turns 1-2, Endurant on the last turn, none on Match sans règles", () => {
    const reg = mk({ ability: ab("Régulier", "+1 si posée au tour 1 ou 2.") });
    const end = mk({ ability: ab("Endurant", "+1 au dernier tour.") });
    const s = setup([reg, end], [reg.id, end.id], [], ["vestiaire", "vestiaire", "sansregles"], 2);
    let x = applyPlays(s.m, s.cat, 0, [{ id: reg.id, lane: 0 }, { id: end.id, lane: 1 }]);
    expect(power(x, s.cat, 0)).toBe(61);
    expect(power(x, s.cat, 1)).toBe(60);
    x = { ...x, turn: 6 };
    expect(power(x, s.cat, 1)).toBe(61);
    const r2 = mk({ ability: ab("Régulier", "+1 si posée au tour 1 ou 2.") });
    const s2 = setup([r2], [r2.id], [], ["vestiaire", "vestiaire", "sansregles"], 1);
    const z = applyPlays(s2.m, s2.cat, 0, [{ id: r2.id, lane: 2 }]);
    expect(power(z, s2.cat, 2)).toBe(r2.stats.PUI); // Match sans règles: PUI terrain, no ability
  });
});

describe("rules", () => {
  it("energy, slots, Octogone and Vestiaire limits", () => {
    const cs = Array.from({ length: 6 }, () => mk({ cost: 1 }));
    const big = mk({ cost: 5 });
    const { m, cat } = setup([...cs, big], [...cs.map((c) => c.id), big.id], [], ["panier", "octogone", "vestiaire"], 5);
    expect(canPlay(m, cat, 0, [], big.id, 0)).toBe(true);
    expect(canPlay(m, cat, 0, [{ id: cs[0].id, lane: 0 }], big.id, 0)).toBe(false); // 6 > 5 energy
    const two: Play[] = [{ id: cs[0].id, lane: 1 }, { id: cs[1].id, lane: 1 }];
    expect(canPlay(m, cat, 0, [{ id: cs[0].id, lane: 1 }], cs[2].id, 1)).toBe(false); // Octogone: 1 place
    expect(two.length).toBe(2);
    expect(canPlay(m, cat, 0, [], cs[2].id, 2)).toBe(false); // Vestiaire closed after turn 4
    const three: Play[] = cs.slice(0, 3).map((c) => ({ id: c.id, lane: 0 }));
    expect(canPlay({ ...m, turn: 6 }, cat, 0, three, cs[4].id, 0)).toBe(false); // Sous le panier: 3 places
    expect(capacityOf(m)).toBe(3 + 1 + 2);
    m.lanes[1].revealed = false;
    expect(capacityOf(m)).toBe(6); // places are known before the reveal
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

describe("match events", () => {
  it("one per turn from turn 2, all different, on a turn where they matter, on a revealed terrain", () => {
    for (let seed = 1; seed < 60; seed++) {
      const tw = drawTwists(makeRng(seed), 6);
      expect(tw.map((t) => t.turn)).toEqual([2, 3, 4, 5, 6]);
      expect(new Set(tw.map((t) => t.id)).size).toBe(5);
      for (const t of tw) {
        const d = TWIST_BY_ID.get(t.id)!;
        expect(t.turn).toBeGreaterThanOrEqual(d.turns[0]);
        expect(t.turn).toBeLessThanOrEqual(d.turns[1]);
        if (d.lane) expect(t.lane).toBeLessThan(Math.min(t.turn, 3));
        else expect(t.lane).toBeUndefined();
      }
    }
  });

  it("Ola: only the cards put down on that terrain during that turn", () => {
    const a = mk({ note: 60 }), b = mk({ note: 60 });
    const s = setup([a, b], [a.id], [b.id], ["vestiaire", "vestiaire", "vestiaire"], 3);
    s.m.twists = [{ id: "ola", turn: 3, lane: 0 }];
    const x = applyPlays(applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }]), s.cat, 1, [{ id: b.id, lane: 1 }]);
    expect(unitBreakdown(x, s.cat, 0, x.lanes[0].units[0]).parts).toContainEqual({ label: "Ola du public", v: OLA });
    expect(unitPower(x, s.cat, 1, x.lanes[1].units[0])).toBe(60);
    expect(unitPower({ ...x, turn: 5 }, s.cat, 0, x.lanes[0].units[0])).toBe(60 + OLA); // kept for the match
  });

  it("Carton rouge: the best note of each camp on the terrain, from its turn on", () => {
    const a = mk({ note: 80 }), b = mk({ note: 60 }), c = mk({ note: 70 });
    const s = setup([a, b, c], [a.id, b.id], [c.id], ["vestiaire", "vestiaire", "vestiaire"], 3);
    s.m.twists = [{ id: "carton", turn: 4, lane: 0 }];
    let x = applyPlays(s.m, s.cat, 0, [{ id: a.id, lane: 0 }, { id: b.id, lane: 0 }]);
    x = applyPlays(x, s.cat, 1, [{ id: c.id, lane: 0 }]);
    expect(standing(x, s.cat).lanes[0]).toEqual([140, 70]);
    x = { ...x, turn: 4 };
    expect(standing(x, s.cat).lanes[0]).toEqual([140 - CARTON, 70 - CARTON]);
  });

  it("energy and closed terrain: Temps additionnel, Remontada, Coupure de courant", () => {
    const big = mk({ cost: 4 }), small = mk({ cost: 1 });
    const s = setup([big, small], [big.id, small.id], [big.id], ["vestiaire", "vague", "vague"], 3);
    expect(canPlay(s.m, s.cat, 0, [], big.id, 1)).toBe(false);
    s.m.twists = [{ id: "additionnel", turn: 3 }];
    expect(energyOf(s.m, 0)).toBe(4);
    expect(canPlay(s.m, s.cat, 0, [], big.id, 1)).toBe(true);
    s.m.twists = [{ id: "remontada", turn: 3, side: 1 }];
    expect([energyOf(s.m, 0), energyOf(s.m, 1)]).toEqual([3, 4]);
    s.m.twists = [{ id: "panne", turn: 3, lane: 1 }];
    expect(playBlock(s.m, s.cat, 0, [], small.id, 1)).toBe("closed");
    expect(playBlock(s.m, s.cat, 0, [], small.id, 2)).toBe(null);
    expect(playBlock({ ...s.m, turn: 4 }, s.cat, 0, [], small.id, 1)).toBe(null); // this turn only
  });

  it("Mercato draws one more card; Remontada helps the camp holding fewer terrains", () => {
    const cards = Array.from({ length: 12 }, () => mk({ note: 60 }));
    const cat = makeCatalog(cards);
    const ids = cards.map((c) => c.id);
    let m = newMatch(ids.slice(0, 6), ids.slice(6), makeRng(3), ["vague", "vague", "vague"]);
    m.twists = [{ id: "mercato", turn: 2 }, { id: "remontada", turn: 3 }];
    const h = m.hand[0].length;
    m = endTurn(m, cat, [[], [{ id: m.hand[1][0].id, lane: 0 }]], makeRng(4));
    expect(m.hand[0].length).toBe(h + 2);
    m = endTurn(m, cat, [[], []], makeRng(4));
    expect(m.twists[1].side).toBe(0);
    expect(energyOf(m, 0)).toBe(4);
  });
});

describe("duos and rivalries", () => {
  it("duo: +DUO each when both are in the same camp on the same terrain", () => {
    const k = mk({ id: 1303, note: 90 }), i = mk({ id: 1311, note: 90 });
    const s = setup([k, i], [k.id, i.id], [], ["vestiaire", "vestiaire", "vestiaire"]);
    const x = applyPlays(s.m, s.cat, 0, [{ id: k.id, lane: 0 }, { id: i.id, lane: 0 }]);
    expect(standing(x, s.cat).lanes[0][0]).toBe(180 + 2 * DUO);
    const y = applyPlays(s.m, s.cat, 0, [{ id: k.id, lane: 0 }, { id: i.id, lane: 1 }]);
    expect(standing(y, s.cat).lanes[0][0]).toBe(90);
  });

  it("rivalry: +RIVAL for the card that joins its rival already on the terrain", () => {
    const k = mk({ id: 1303, note: 90 }), c = mk({ id: 1307, note: 85 });
    const s = setup([k, c], [k.id], [c.id], ["vestiaire", "vestiaire", "vestiaire"], 2);
    let x = applyPlays(s.m, s.cat, 1, [{ id: c.id, lane: 0 }]);
    x = applyPlays({ ...x, turn: 3 }, s.cat, 0, [{ id: k.id, lane: 0 }]);
    const bd = unitBreakdown(x, s.cat, 0, x.lanes[0].units[1]);
    expect(bd.parts).toContainEqual({ label: "rivalité", v: RIVAL });
    expect(unitPower(x, s.cat, 0, x.lanes[0].units[0])).toBe(85); // the one already there gets nothing
    // same turn: nobody answers
    const y = applyPlays(applyPlays(s.m, s.cat, 1, [{ id: c.id, lane: 0 }]), s.cat, 0, [{ id: k.id, lane: 0 }]);
    expect(standing(y, s.cat).lanes[0]).toEqual([90, 85]);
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
