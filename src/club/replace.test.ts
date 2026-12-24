import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { indexCatalog } from "../data/catalog";
import type { Card, Catalog, FootPos, RawCatalog } from "../data/types";
import { squadChemistry } from "./chemistry";
import { FORMATIONS } from "./formations";
import { bestSlotFor, candidatesFor, findSlot, movedCards, rateSquad, sameSquad } from "./replace";
import { autoBuild, emptySquad, placeCard, squadNote, type Squad } from "./squad";

const card = (id: string, pos: FootPos, note: number, extra: Partial<Card> = {}): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos, note, rarity: 0, stats: [1, 1, 1], nation: "", club: "",
  league: "", born: null, img: "", imgHi: null, facts: [], ...extra,
});
const catalogOf = (cards: Card[]): Catalog =>
  indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });

/** One card at each position of the 4-3-3, all rated 80, with nothing in common: ids p0 to p10. */
const eleven = () => FORMATIONS["4-3-3"].map((s, i) => card(`p${i}`, s.pos, 80));
const squadOf = (cards: Card[]): Squad => ({ ...emptySquad(), xi: cards.map((c) => c.id) });
const xi = (index: number) => ({ zone: "xi" as const, index });
const bench = (index: number) => ({ zone: "bench" as const, index });

describe("rateSquad", () => {
  it("donne la note, le collectif et leur produit", () => {
    const cards = eleven();
    const s = squadOf(cards);
    const cat = catalogOf(cards);
    expect(rateSquad(s, cat)).toEqual({ note: 80, chem: 0, value: 80 * 0.94 });
  });
});

describe("findSlot", () => {
  it("trouve une carte sur le terrain, sur le banc, ou nulle part", () => {
    const s = { ...squadOf(eleven()), bench: [null, "sub", null, null, null] };
    expect(findSlot(s, "p3")).toEqual(xi(3));
    expect(findSlot(s, "sub")).toEqual(bench(1));
    expect(findSlot(s, "x")).toBeNull();
  });
});

describe("candidatesFor", () => {
  const starters = eleven();
  const better = card("better", "BU", 91);
  const worse = card("worse", "BU", 60);
  const mate = card("mate", "BU", 80, { nation: "fr" });
  const winger = card("winger", "AD", 85);
  const sub = card("sub", "BU", 70);
  // p10, the left winger, shares a country with « mate »: the two are linked in the 4-3-3.
  starters[10] = { ...starters[10]!, nation: "fr" };
  const owned = [...starters, better, worse, mate, winger, sub];
  const cat = catalogOf(owned);
  const s = { ...squadOf(starters), bench: ["sub", null, null, null, null] };

  it("trie par gain pour l'équipe et donne les deux écarts", () => {
    const list = candidatesFor(s, xi(9), owned, cat);
    expect(list[0]!.card.id).toBe("better");
    expect(list[0]!.dNote).toBe(squadNote(placeCard(s, "better", xi(9)), cat) - squadNote(s, cat));
    expect(list[0]!.dNote).toBeGreaterThan(0);
    const linked = list.find((c) => c.card.id === "mate")!;
    expect(linked.dNote).toBe(0);
    expect(linked.dChem).toBe(squadChemistry(placeCard(s, "mate", xi(9)), cat).total);
    expect(linked.dChem).toBeGreaterThan(0);
    for (let i = 1; i < list.length; i++) {
      if (list[i - 1]!.fit === list[i]!.fit) expect(list[i - 1]!.gain).toBeGreaterThanOrEqual(list[i]!.gain);
    }
    expect(list.some((c) => c.gain < 0)).toBe(true);
  });
  it("ceux du poste d'abord, puis les postes voisins, puis les autres, même quand ils rapportent plus", () => {
    // For the centre back of the 4-3-3: a weak man of the position, a neighbour and a great striker.
    const own = card("own", "DC", 66);
    const near = card("near", "MDC", 99);
    const far = card("far", "BU", 97);
    const best = card("best", "DC", 84);
    const all = [...starters, own, near, far, best];
    const list = candidatesFor(s, xi(3), all, catalogOf(all));
    expect(list.map((c) => c.fit)).toEqual(list.map((c) => c.fit).sort((a, b) => b - a));
    expect(list[0]!.card.id).toBe("best");
    const rank = (id: string) => list.findIndex((c) => c.card.id === id);
    expect(rank("own")).toBeLessThan(rank("near"));
    expect(rank("near")).toBeLessThan(rank("far"));
    expect(list[rank("near")]!.gain).toBeGreaterThan(list[rank("best")]!.gain);
  });
  it("un joueur bien plus faible ne passe pas devant pour un lien de plus, à note d'équipe égale", () => {
    // Both leave the team's rating where it is: only the weak one shares p10's country.
    const good = card("good", "BU", 75);
    const weak = card("weak", "BU", 56, { nation: "fr" });
    const all = [...starters, good, weak];
    const list = candidatesFor(s, xi(9), all, catalogOf(all));
    const at = (id: string) => list.findIndex((c) => c.card.id === id);
    expect(list[at("weak")]!.dNote).toBe(list[at("good")]!.dNote);
    expect(list[at("weak")]!.dChem).toBeGreaterThan(list[at("good")]!.dChem);
    expect(at("good")).toBeLessThan(at("weak"));
  });
  it("propose toutes les cartes du club sauf l'occupant, avec leur place actuelle", () => {
    const list = candidatesFor(s, xi(9), owned, cat);
    expect(list).toHaveLength(owned.length - 1);
    expect(list.some((c) => c.card.id === "p9")).toBe(false);
    expect(list.find((c) => c.card.id === "sub")!.at).toEqual(bench(0));
    expect(list.find((c) => c.card.id === "p8")!.at).toEqual(xi(8));
    expect(list.find((c) => c.card.id === "better")!.at).toBeNull();
    expect(list.find((c) => c.card.id === "winger")!.fit).toBe(0.9);
  });
  it("à gain égal, ceux du poste d'abord", () => {
    // 72 at his position and 80 next to it weigh the same: 72.
    const own = card("zz", "BU", 72);
    const near = card("aa", "AD", 80);
    const list = candidatesFor(emptySquad(), xi(9), [near, own], catalogOf([near, own]));
    expect(list.map((c) => c.card.id)).toEqual(["zz", "aa"]);
    expect(list[0]!.gain).toBe(list[1]!.gain);
  });
  it("sur le banc, personne n'est hors de son poste", () => {
    expect(candidatesFor(s, bench(1), owned, cat).every((c) => c.fit === 1)).toBe(true);
  });
  it("personne quand le club n'a que l'occupant", () => {
    expect(candidatesFor(squadOf([better]), xi(0), [better], cat)).toEqual([]);
  });
});

describe("bestSlotFor", () => {
  it("parmi les places de son poste, celle où l'équipe gagne le plus", () => {
    const cards = eleven();
    cards[3] = { ...cards[3]!, note: 62 };
    const dc = card("dc", "DC", 84);
    expect(bestSlotFor(squadOf(cards), dc, catalogOf([...cards, dc]))).toEqual(xi(3));
  });
  it("garde son poste même si l'équipe gagnait plus ailleurs", () => {
    const cards = eleven();
    cards[5] = { ...cards[5]!, note: 40 };
    const bu = card("bu", "BU", 82);
    expect(bestSlotFor(squadOf(cards), bu, catalogOf([...cards, bu]))).toEqual(xi(9));
  });
  it("sans place à son poste, n'importe laquelle", () => {
    const cards = eleven();
    cards[5] = { ...cards[5]!, note: 40 };
    const moc = card("moc", "MOC", 82);
    expect(bestSlotFor(squadOf(cards), moc, catalogOf([...cards, moc]))).toEqual(xi(5));
  });
  it("dans une équipe vide, un gardien va dans les cages", () => {
    const g = card("g", "G", 70);
    expect(bestSlotFor(emptySquad(), g, catalogOf([g]))).toEqual(xi(0));
  });
});

describe("sameSquad", () => {
  const s = squadOf(eleven());
  it("compare la formation et chaque place", () => {
    expect(sameSquad(s, { ...s, xi: [...s.xi], bench: [...s.bench] })).toBe(true);
    expect(sameSquad(s, { ...s, formation: "4-4-2" })).toBe(false);
    expect(sameSquad(s, placeCard(s, "p1", xi(2)))).toBe(false);
  });
  it("reconnaît l'équipe auto déjà en place", () => {
    const full = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
    const cards = full.cards.slice(0, 40);
    const auto = autoBuild(cards, "4-4-2", full);
    expect(sameSquad(auto, autoBuild(cards, "4-4-2", full))).toBe(true);
  });
});

describe("movedCards", () => {
  it("dit qui a changé de place, dans l'ordre des nouvelles places : terrain puis banc", () => {
    const s = { ...squadOf(eleven()), bench: ["sub", null, null, null, null] };
    expect(movedCards(s, placeCard(s, "sub", xi(4)))).toEqual(["sub", "p4"]);
    expect(movedCards(s, placeCard(s, "p9", xi(1)))).toEqual(["p9", "p1"]);
    expect(movedCards(s, s)).toEqual([]);
    expect(movedCards(emptySquad(), s)).toEqual([...s.xi, "sub"]);
  });
});
