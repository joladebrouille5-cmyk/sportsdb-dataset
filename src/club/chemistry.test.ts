import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { indexCatalog } from "../data/catalog";
import type { Card, Catalog, RawCatalog } from "../data/types";
import { chemistryFactor, linkBetween, squadChemistry } from "./chemistry";
import { FORMATION_IDS, FORMATIONS, type FormationId } from "./formations";
import { autoBuild, emptySquad, placeCard, type Squad } from "./squad";

/** A card of club "c", league "l" and country "fr" unless told otherwise. */
const card = (id: string, more: Partial<Card> = {}): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos: "MC", note: 80, rarity: 2, stats: [1, 1, 1],
  nation: "fr", club: "c", league: "l", born: null, img: "", imgHi: null, facts: [], ...more,
});
/** Nothing in common with anybody. */
const stranger = (id: string, more: Partial<Card> = {}) =>
  card(id, { club: `c${id}`, league: `l${id}`, nation: `n${id}`, ...more });
const catalogOf = (cards: Card[]): Catalog =>
  indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });

const full = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

/** An eleven at its positions on a formation, ids p0 to p10. */
function lineUp(make: (id: string, more: Partial<Card>) => Card, f: FormationId = "4-3-3") {
  const cards = FORMATIONS[f].map((s, i) => make(`p${i}`, { pos: s.pos }));
  const squad: Squad = { ...emptySquad(f), xi: cards.map((c) => c.id) };
  return { cards, squad, cat: catalogOf(cards) };
}

describe("linkBetween", () => {
  const a = card("a");
  const with_ = (more: Partial<Card>) => linkBetween(a, stranger("b", more));

  it("compte le club 3, le championnat 1, la nation 1, et nomme le plus fort", () => {
    expect(with_({})).toEqual({ kind: "aucun", points: 0 });
    expect(with_({ nation: "fr" })).toEqual({ kind: "nation", points: 1 });
    expect(with_({ league: "l" })).toEqual({ kind: "ligue", points: 1 });
    expect(with_({ league: "l", nation: "fr" })).toEqual({ kind: "ligue", points: 2 });
    expect(with_({ club: "c", league: "l" })).toEqual({ kind: "club", points: 3 });
    expect(with_({ club: "c", league: "l", nation: "fr" })).toEqual({ kind: "club", points: 4 });
  });
  it("ne lie pas deux cartes par ce qui leur manque", () => {
    const none = { club: "", league: "", nation: "" };
    expect(linkBetween(card("a", none), card("b", none))).toEqual({ kind: "aucun", points: 0 });
  });
});

describe("squadChemistry", () => {
  it("un onze du même club et de la même nation, à ses postes : 100", () => {
    for (const f of FORMATION_IDS) {
      const { squad, cat } = lineUp(card, f);
      const chemistry = squadChemistry(squad, cat);
      expect(chemistry.total, f).toBe(100);
      expect(chemistry.perSlot, f).toEqual(Array(11).fill(8));
    }
  });
  it("un onze sans rien en commun : 0, tous les liens sans couleur", () => {
    const { squad, cat } = lineUp(stranger);
    const chemistry = squadChemistry(squad, cat);
    expect(chemistry.total).toBe(0);
    expect(chemistry.perSlot).toEqual(Array(11).fill(0));
    expect(chemistry.links.every((l) => l.kind === "aucun" && l.points === 0)).toBe(true);
  });
  it("donne chaque lien de la formation une seule fois, le plus petit créneau d'abord", () => {
    for (const f of FORMATION_IDS) {
      const { squad, cat } = lineUp(card, f);
      const { links } = squadChemistry(squad, cat);
      expect(links.every((l) => l.a < l.b && FORMATIONS[f][l.a]!.links.includes(l.b)), f).toBe(true);
      expect(new Set(links.map((l) => `${l.a}-${l.b}`)).size, f).toBe(links.length);
      expect(links.length, f).toBe(FORMATIONS[f].reduce((n, s) => n + s.links.length, 0) / 2);
    }
  });
  it("divise par deux les points d'un joueur hors poste, après le plafond", () => {
    const { squad, cat } = lineUp(card);
    // The two central midfielders' places (MC, slot 5) and the keeper's (slot 0) exchanged.
    const moved = placeCard(squad, "p5", { zone: "xi", index: 0 });
    const chemistry = squadChemistry(moved, cat);
    expect(chemistry.perSlot[0]).toBe(4);
    expect(chemistry.perSlot[5]).toBe(4);
    // 9 × 8 + 2 × 4 = 80 out of 88.
    expect(chemistry.total).toBe(91);
  });
  it("ne liste pas le lien d'un créneau vide ou d'une carte inconnue", () => {
    const { squad, cat } = lineUp(card);
    for (const hole of [null, "gone"]) {
      const holed = { ...squad, xi: squad.xi.map((id, i) => (i === 0 ? hole : id)) };
      const chemistry = squadChemistry(holed, cat);
      expect(chemistry.links.some((l) => l.a === 0)).toBe(false);
      expect(chemistry.perSlot[0]).toBe(0);
      expect(chemistry.total).toBeLessThan(100);
    }
  });
  it("une équipe vide, ou un joueur seul : 0, aucun lien", () => {
    const { cat } = lineUp(card);
    const none = { total: 0, perSlot: Array(11).fill(0), links: [] };
    expect(squadChemistry(emptySquad(), cat)).toEqual(none);
    expect(squadChemistry(placeCard(emptySquad(), "p3", { zone: "xi", index: 3 }), cat)).toEqual(none);
  });
  it("arrondit le total", () => {
    const { cat } = lineUp(card);
    // One link of 4 points between the keeper and a centre back: 8 out of 88.
    const two = placeCard(placeCard(emptySquad(), "p0", { zone: "xi", index: 0 }), "p2", { zone: "xi", index: 2 });
    expect(squadChemistry(two, cat).total).toBe(9);
  });
});

describe("chemistryFactor", () => {
  it("va de −6 % à +6 %", () => {
    expect(chemistryFactor(0)).toBe(0.94);
    expect(chemistryFactor(50)).toBe(1);
    expect(chemistryFactor(100)).toBe(1.06);
    expect(chemistryFactor(25)).toBeCloseTo(0.97, 10);
  });
});

describe("autoBuild et le collectif", () => {
  it("avec les cartes du PSG : au moins 85", () => {
    const psg = full.byClub.get("133714")!;
    for (const f of FORMATION_IDS) {
      expect(squadChemistry(autoBuild(psg, f, full), full).total, f).toBeGreaterThanOrEqual(85);
    }
  });
});
