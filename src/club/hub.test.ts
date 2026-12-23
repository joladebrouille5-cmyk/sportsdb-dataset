import { describe, expect, it } from "vitest";
import { indexCatalog } from "../data/catalog";
import type { Card, FootPos } from "../data/types";
import { clubNote, playAction, teamStar } from "./hub";
import { emptySquad, placeCard, squadNote, type Squad } from "./squad";

const card = (id: string, note: number, name = id, pos: FootPos = "MC"): Card => ({
  id, pid: id, sport: "foot", name, short: name, pos, note, rarity: 0, stats: [1, 1, 1], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
const cards = [card("a", 70, "Zoé"), card("b", 90), card("c", 90, "Abel"), card("d", 95)];
const cat = indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });
const team = (xi: string[], bench: string[] = []): Squad => {
  let s = emptySquad();
  xi.forEach((id, index) => (s = placeCard(s, id, { zone: "xi", index })));
  bench.forEach((id, index) => (s = placeCard(s, id, { zone: "bench", index })));
  return s;
};

describe("teamStar", () => {
  it("prend la meilleure note des titulaires, avant un remplaçant mieux noté", () => {
    expect(teamStar(team(["a", "b"], ["d"]), cat)?.id).toBe("b");
  });
  it("départage deux notes égales par le nom", () => {
    expect(teamStar(team(["b", "c"]), cat)?.id).toBe("c");
  });
  it("se rabat sur le banc quand aucun titulaire n'est placé", () => {
    expect(teamStar(team([], ["a"]), cat)?.id).toBe("a");
  });
  it("ne trouve personne dans une équipe vide, ni une carte inconnue", () => {
    expect(teamStar(emptySquad(), cat)).toBeNull();
    expect(teamStar(team(["disparu"]), cat)).toBeNull();
  });
});

describe("clubNote", () => {
  it("est la note de l'équipe de foot, seule section", () => {
    const foot = team(["b", "d"]);
    expect(clubNote({ foot }, cat)).toBe(squadNote(foot, cat));
    expect(clubNote({ foot }, cat)).toBeGreaterThan(0);
  });
  it("n'existe pas sans titulaire", () => {
    expect(clubNote({ foot: emptySquad() }, cat)).toBeNull();
    expect(clubNote({ foot: team([], ["d"]) }, cat)).toBeNull();
  });
});

describe("playAction", () => {
  const full = (): Squad => ({ ...emptySquad(), xi: Array.from({ length: 11 }, (_, i) => `p${i}`) });
  it("propose de jouer quand le onze est complet, banc vide compris", () => {
    expect(playAction(full())).toEqual({ label: "Jouer" });
  });
  it("renvoie vers le premier trou du onze", () => {
    const squad = full();
    squad.xi[4] = null;
    squad.xi[9] = null;
    expect(playAction(squad)).toEqual({ label: "Compléter l’équipe", slot: { zone: "xi", index: 4 } });
  });
  it("renvoie à la première place pour un club sans équipe", () => {
    expect(playAction(emptySquad())).toEqual({ label: "Compléter l’équipe", slot: { zone: "xi", index: 0 } });
  });
});
