import { describe, expect, it } from "vitest";
import { FORMATIONS } from "../../../club/formations";
import type { Card, FootPos } from "../../../data/types";
import { injuryChoices, replacements } from "./decisions";
import type { TeamSheet, TeamState } from "./types";

const card = (id: string, pos: FootPos, note = 70): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos, note, rarity: 1, stats: [note, note, note], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});

/** A 4-3-3 with this bench; `misplaced` puts a card on a slot that may not be its own. */
function team(bench: Card[], misplaced: { slot: number; card: Card } | null = null): TeamState {
  const xi = FORMATIONS["4-3-3"].map((s, i) => (misplaced?.slot === i ? misplaced.card : card(`p${i}`, s.pos)));
  const sheet: TeamSheet = {
    name: "Nord", short: "NOR", crest: null, squad: { formation: "4-3-3", xi: xi.map((c) => c.id), bench: [] },
    xi, bench, chem: { total: 50, perSlot: [], links: [] }, style: null,
  };
  return {
    side: "home", sheet, slots: xi.map((c) => ({ card: c, stamina: 100, booked: false })), bench, changes: 0,
    mode: "normal", tactic: "equilibre",
  };
}
const CENTRE_BACK = 2;
const HOLDING = 6;
const STRIKER = 9;
const offered = (t: TeamState, slot: number) =>
  Object.fromEntries(injuryChoices(t, slot, replacements(t, slot)).map((c) => [c.option.id, c]));

describe("blessure : plus offensif, plus défensif", () => {
  it("avant-centre blessé, des milieux sur le banc : aucun n'est plus offensif que celui qui sort", () => {
    const { poste, offensif, defensif } = offered(team([card("mc", "MC", 80), card("moc", "MOC", 60)]), STRIKER);
    expect(poste!.sub!.card.id).toBe("mc");
    // The change of posture instead, with the same player.
    expect(offensif!.sub!.card.id).toBe("mc");
    expect(offensif!.mode).toBe("attaque");
    expect(offensif!.option.effect).not.toContain("offensif");
    expect(defensif!.mode).toBe("ferme");
  });

  it("milieu défensif blessé : le meneur est plus offensif, le défenseur plus défensif", () => {
    const { poste, offensif, defensif } = offered(team([card("mdc", "MDC"), card("moc", "MOC"), card("dc", "DC")]), HOLDING);
    expect(poste!.sub!.card.id).toBe("mdc");
    expect(offensif!.sub!.card.id).toBe("moc");
    expect(offensif!.option.effect).toMatch(/^Plus offensif/);
    expect(defensif!.sub!.card.id).toBe("dc");
    expect(defensif!.option.effect).toMatch(/^Plus défensif/);
  });

  it("c'est la carte de celui qui sort qui compte, pas la place qu'il tenait", () => {
    // A striker filling in at centre-back: a midfielder is no more attacking than he is.
    const lent = team([card("dc", "DC", 80), card("mc", "MC")], { slot: CENTRE_BACK, card: card("lent", "BU") });
    const { poste, offensif } = offered(lent, CENTRE_BACK);
    expect(poste!.sub!.card.id).toBe("dc");
    expect(offensif!.sub!.card.id).toBe("dc");
    expect(offensif!.mode).toBe("attaque");
  });

  it("jamais « plus défensif » qu'un remplaçant déjà plus défensif", () => {
    // Striker out: the holding midfielder comes on by default, and the playmaker is no more defensive than he is.
    const { poste, defensif } = offered(team([card("mdc", "MDC", 90), card("moc", "MOC", 50)]), STRIKER);
    expect(poste!.sub!.card.id).toBe("mdc");
    expect(defensif!.sub!.card.id).toBe("mdc");
    expect(defensif!.mode).toBe("ferme");
  });
});
