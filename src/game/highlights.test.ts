import { describe, expect, it } from "vitest";
import { makeCatalog } from "./cards";
import { endTurn, newMatch } from "./match";
import { highlights, mvp, shortName, TIE_WORD } from "./highlights";
import { makeRng } from "./rng";
import type { Card } from "./types";

let nid = 1;
const mk = (o: Partial<Card>): Card => ({
  id: nid++, name: `Joueur ${nid}`, sport: "foot", pos: "X", team: `T${nid}`, rarity: 0, note: 60, cost: 1,
  stats: { VIT: 60, TEC: 60, PUI: 60 }, ability: null, img: "", ...o,
});

function play(cards: Card[], p0: { id: number; lane: number }[], p1: { id: number; lane: number }[], tids: string[]) {
  const cat = makeCatalog(cards);
  const m = newMatch([], [], makeRng(1), tids);
  m.lanes.forEach((l) => (l.revealed = true));
  m.turn = 5;
  m.hand = [p0.map((p) => ({ id: p.id, mod: 0 })), p1.map((p) => ({ id: p.id, mod: 0 }))];
  return { prev: m, next: endTurn(m, cat, [p0, p1], makeRng(2)), cat };
}

describe("highlights", () => {
  it("short names for the commentary", () => {
    expect(shortName("Kylian Mbappé")).toBe("Mbappé");
    expect(shortName("Vinícius Júnior")).toBe("Vinícius");
    expect(shortName("Rodri")).toBe("Rodri");
  });

  it("short names keep the particles of the surname, and the given name is never taken for one", () => {
    expect(shortName("Kevin De Bruyne")).toBe("De Bruyne");
    expect(shortName("Virgil van Dijk")).toBe("van Dijk");
    expect(shortName("Micky van de Ven")).toBe("van de Ven");
    expect(shortName("Montana De La Rosa")).toBe("De La Rosa");
    expect(shortName("Elizeu Zaleski dos Santos")).toBe("dos Santos");
    expect(shortName("Alexis Mac Allister")).toBe("Mac Allister");
    expect(shortName("Al Horford")).toBe("Horford");
    expect(shortName("El Chadaille Bitshiabu")).toBe("Bitshiabu");
    expect(shortName("Randal Kolo Muani")).toBe("Kolo Muani");
    expect(shortName("Jaren Jackson Jr.")).toBe("Jackson");
    expect(shortName("Lonnie Walker IV")).toBe("Walker");
    expect(shortName("Triple H")).toBe("Triple H");
    expect(shortName("  Kylian   Mbappé ")).toBe("Mbappé");
  });

  it("one play per terrain with new cards: the strongest new card, in the venue's sport, its best stat on a ★ terrain", () => {
    const striker = mk({ name: "Erling Haaland", note: 90, stats: { VIT: 80, TEC: 75, PUI: 95 } });
    const defender = mk({ note: 60 });
    const pivot = mk({ name: "Rudy Gobert", sport: "basket", note: 70, stats: { VIT: 50, TEC: 60, PUI: 90 } });
    const { prev, next, cat } = play(
      [striker, defender, pivot],
      [{ id: striker.id, lane: 0 }],
      [{ id: defender.id, lane: 0 }, { id: pivot.id, lane: 2 }],
      ["plein", "vestiaire", "panier"], // foot ★, —, basket PUI
    );
    const h = highlights(prev, next, cat);
    expect(h.map((x) => x.li)).toEqual([0, 2]); // nothing put down on terrain 2
    expect(h[0]).toMatchObject({ side: 0, name: "Haaland", kind: "foot", stat: "PUI", move: "frappe", result: "BUT !", outcome: "hit" });
    expect(h[0].target).toBeDefined();
    expect(h[1]).toMatchObject({ side: 1, kind: "basket", move: "dunke", result: "DUNK !", outcome: "hit", target: undefined });
  });

  it("on a VIT/TEC/PUI terrain the move comes from the terrain's stat, the one the card plays with", () => {
    const striker = mk({ name: "Erling Haaland", note: 90, stats: { VIT: 80, TEC: 75, PUI: 95 } });
    const { prev, next, cat } = play([striker], [{ id: striker.id, lane: 0 }], [], ["synth", "vestiaire", "vestiaire"]); // foot, TEC
    expect(highlights(prev, next, cat)[0]).toMatchObject({ name: "Haaland", stat: "TEC", move: "dribble", result: "BUT !" });
  });

  it("a goalkeeper makes a save, not a goal; the MVP is the best card of a side", () => {
    const gk = mk({ name: "Thibaut Courtois", pos: "Gardien", note: 88 }), x = mk({ note: 50 });
    const { prev, next, cat } = play([gk, x], [{ id: gk.id, lane: 0 }], [{ id: x.id, lane: 0 }], ["plein", "vestiaire", "vestiaire"]);
    expect(highlights(prev, next, cat)[0]).toMatchObject({ move: "relance", result: "PARADE !" });
    expect(mvp(next, cat, 0)).toMatchObject({ id: gk.id, li: 0 });
    expect(mvp(next, cat, 1)!.id).toBe(x.id);
  });

  it("a play that does not take the lead is stopped, an equal one is a tie", () => {
    const a = mk({ note: 60 }), b = mk({ note: 80 }), c = mk({ note: 70 }), d = mk({ note: 70 });
    const { prev, next, cat } = play([a, b, c, d], [{ id: a.id, lane: 1 }, { id: c.id, lane: 0 }], [{ id: b.id, lane: 1 }, { id: d.id, lane: 0 }], ["vestiaire", "vestiaire", "vestiaire"]);
    const h = highlights(prev, next, cat);
    expect(h.find((x) => x.li === 1)).toMatchObject({ side: 1, outcome: "hit" }); // the 80 is the strongest new card there
    expect(h.find((x) => x.li === 0)!.result).toBe(TIE_WORD);
  });
});
