import { describe, expect, it } from "vitest";
import { newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { Card, Rarity } from "../data/types";
import { forSale, matchReward, quickSellValue, sellCard } from "./wallet";

const card = (id: string, rarity: Rarity, note: number): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos: "MC", note, rarity, stats: [1, 1, 1], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
const cat = indexCatalog({
  version: "t", cards: [card("a", 2, 80), card("b", 0, 55), card("c", 1, 70)],
  clubs: {}, leagues: {}, nations: {}, backdrops: [],
});
const owning = (...ids: string[]): Save => ({
  ...newSave(0), owned: Object.fromEntries(ids.map((id) => [id, { at: 1, seen: true }])),
});

describe("quickSellValue", () => {
  it.each([
    [0, 52, 50], [0, 58, 60], [0, 64, 70],
    [1, 65, 80], [1, 70, 115], [1, 74, 140],
    [2, 75, 150], [2, 79, 260], [2, 84, 400],
    [3, 85, 1500], [3, 91, 1750], [3, 97, 2000],
  ] as const)("rareté %i, note %i : %i pièces", (rarity, note, coins) => {
    expect(quickSellValue(card("x", rarity, note))).toBe(coins);
  });
  it("borne les notes hors de la tranche et arrondit à 5", () => {
    expect(quickSellValue(card("x", 0, 40))).toBe(50);
    expect(quickSellValue(card("x", 3, 99))).toBe(2000);
    for (let note = 52; note <= 97; note++) {
      for (const r of [0, 1, 2, 3] as const) expect(quickSellValue(card("x", r, note)) % 5).toBe(0);
    }
  });
});

describe("sellCard", () => {
  it("vend une carte hors de l'équipe", () => {
    const s = sellCard(owning("a", "b"), "a", cat);
    expect(s.coins).toBe(1000 + quickSellValue(cat.byId.get("a")!));
    expect(Object.keys(s.owned)).toEqual(["b"]);
  });
  it("refuse un titulaire ou un remplaçant : la même sauvegarde", () => {
    const base = owning("a", "b");
    const s: Save = {
      ...base,
      squads: { foot: { formation: "4-3-3", xi: ["a", ...Array(10).fill(null)], bench: ["b", null, null, null, null] } },
    };
    expect(sellCard(s, "a", cat)).toBe(s);
    expect(sellCard(s, "b", cat)).toBe(s);
  });
  it("une carte non possédée, inconnue ou déjà vendue ne change rien", () => {
    const s = owning("a", "gone");
    expect(sellCard(s, "c", cat)).toBe(s);
    expect(sellCard(s, "gone", cat)).toBe(s);
    expect(sellCard(s, "toString", cat)).toBe(s);
    const sold = sellCard(s, "a", cat);
    expect(sellCard(sold, "a", cat)).toBe(sold);
  });
});

describe("forSale", () => {
  const foot = (xi: (string | null)[], bench: (string | null)[]) => ({ foot: { formation: "4-3-3" as const, xi, bench } });
  it("dit si une carte peut être vendue, et sinon pourquoi", () => {
    const s = owning("a", "b", "c");
    const team: Save = { ...s, squads: foot(["a", ...Array(10).fill(null)], ["b", null, null, null, null]) };
    expect([forSale(team, "a"), forSale(team, "b"), forSale(team, "c")]).toEqual(["team", "team", "yes"]);
    expect(forSale(team, "nobody")).toBe("no");
    expect(forSale(team, "toString")).toBe("no");
  });
  it("une carte de l'équipe qui n'est plus au club n'est pas à vendre non plus", () => {
    const s: Save = { ...owning("b"), squads: foot(["a", ...Array(10).fill(null)], [null, null, null, null, null]) };
    expect(forSale(s, "a")).toBe("no");
  });
});

describe("matchReward", () => {
  it("va de 150 à 400 pièces", () => {
    expect(matchReward(10, "D")).toBe(150);
    expect(matchReward(10, "N")).toBe(190);
    expect(matchReward(10, "V")).toBe(250);
    expect(matchReward(1, "V")).toBe(400);
    expect(matchReward(1, "D")).toBe(245);
    expect(matchReward(5, "N")).toBe(257);
  });
  it("monte avec la division et avec le résultat, sans sortir des bornes", () => {
    for (let d = 10; d >= 1; d--) {
      expect(matchReward(d, "V")).toBeGreaterThan(matchReward(d, "N"));
      expect(matchReward(d, "N")).toBeGreaterThan(matchReward(d, "D"));
      if (d > 1) expect(matchReward(d - 1, "D")).toBeGreaterThan(matchReward(d, "D"));
    }
    expect(matchReward(0, "V")).toBe(400);
    expect(matchReward(12, "D")).toBe(150);
  });
});
