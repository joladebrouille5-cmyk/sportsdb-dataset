import { describe, expect, it } from "vitest";
import { chemistryFactor } from "../../../club/chemistry";
import { FORMATIONS } from "../../../club/formations";
import type { Card, FootPos } from "../../../data/types";
import { fatigueFactor, forces, gapFor, keeper, lineForms, placed, slotPos } from "./forces";
import type { TeamSheet, TeamState } from "./types";

const card = (id: string, pos: FootPos): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos, note: 70, rarity: 1, stats: [70, 70, 70], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
function team(chem = 50): TeamState {
  const xi = FORMATIONS["4-3-3"].map((s, i) => card(`p${i}`, s.pos));
  const sheet: TeamSheet = {
    name: "Nord", short: "NOR", crest: null, squad: { formation: "4-3-3", xi: xi.map((c) => c.id), bench: [] },
    xi, bench: [], chem: { total: chem, perSlot: [], links: [] }, style: null,
  };
  return {
    side: "home", sheet, slots: xi.map((c) => ({ card: c, stamina: 100, booked: false })), bench: [], changes: 0,
    mode: "normal", tactic: "equilibre",
  };
}

describe("forces", () => {
  it("onze au poste, collectif 50 : les stats telles quelles", () => {
    expect(forces(team())).toEqual({ attack: 70, creation: 70, defence: 70 });
    expect(lineForms(team())).toEqual({ att: 70, mid: 70, def: 70 });
  });

  it("la place d'un joueur est celle de la formation, la fatigue coûte 15 % au plus", () => {
    expect(slotPos(team(), 0)).toBe("G");
    expect(slotPos(team(), 9)).toBe("BU");
    expect(fatigueFactor(100)).toBe(1);
    expect(fatigueFactor(0)).toBe(0.85);
  });

  it("collectif des titulaires seulement, et fatigue", () => {
    expect(forces(team(100)).attack).toBeCloseTo(70 * chemistryFactor(100));
    const fresh = team(100);
    fresh.slots[9] = { card: card("sub", "BU"), stamina: 100, booked: false };
    expect(forces(fresh).attack).toBeLessThan(forces(team(100)).attack);
    const tired = team();
    for (const p of tired.slots) p!.stamina = 0;
    expect(forces(tired).defence).toBeCloseTo(70 * 0.85);
  });

  it("à dix, tout est multiplié par 0,85 ; sans gardien, personne dans les buts", () => {
    const ten = team();
    ten.slots[5] = null;
    expect(forces(ten).creation).toBeCloseTo(70 * 0.85);
    expect(placed(ten)).toHaveLength(10);
    expect(keeper(ten)!.player.card.id).toBe("p0");
    ten.slots[0] = null;
    expect(keeper(ten)).toBeNull();
  });

  it("un trou devant l'attaquant : les deux défenseurs les plus proches n'ont rien en commun", () => {
    const rival = team();
    expect(gapFor(team(), 9, rival)).toBeNull();
    // The 4-3-3's striker faces the two centre-backs, its right winger the left-back and the centre-back next to him.
    Object.assign(rival.slots[2]!.card, { club: "x", league: "y", nation: "z" });
    const striker = gapFor(team(), 9, rival)!;
    expect(striker.pair.map((c) => c.id).sort()).toEqual(["p2", "p3"]);
    expect(striker.central).toBe(true);
    expect(gapFor(team(), 8, rival)).toBeNull();
    Object.assign(rival.slots[4]!.card, { club: "a", league: "b", nation: "c" });
    expect(gapFor(team(), 8, rival)!.central).toBe(false);
    // One defender left: nobody to agree with.
    for (const i of [1, 2, 3]) rival.slots[i] = null;
    expect(gapFor(team(), 9, rival)).toBeNull();
  });
});
