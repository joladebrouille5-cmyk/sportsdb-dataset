import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { Card, Rarity, RawCatalog } from "../data/types";
import { planOpening } from "./opening";
import { buyPack, claimFreePack, packRng, revealPack, type PendingPack } from "./packs";
import { quickSellValue } from "./wallet";

const card = (id: string, rarity: Rarity, note: number): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos: "MC", note, rarity, stats: [1, 1, 1], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
const cards = [
  card("b1", 0, 55), card("b2", 0, 60), card("b3", 0, 61), card("s1", 1, 66), card("s2", 1, 70), card("g1", 2, 76),
  card("g2", 2, 82), card("g3", 2, 82), card("e1", 3, 86), card("e2", 3, 92),
];
const cat = indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });
const real = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

const pack = (ids: string[], best = ids[0]!): PendingPack => ({ id: "p", pack: "classique", cards: ids, best, at: 0 });
const plan = (ids: string[], owned: string[] = [], best?: string) =>
  planOpening(pack(ids, best), Object.fromEntries(owned.map((id) => [id, { at: 0, seen: true }])), cat);
const names = (p: ReturnType<typeof plan>, list: number[]) => list.map((i) => p.cards[i]!.card.id);

describe("planOpening", () => {
  it("les cartes de la meilleure à la moins bonne", () => {
    const p = plan(["b1", "g1", "s2", "e1", "b2"]);
    expect(p.cards.map((c) => c.card.id)).toEqual(["e1", "g1", "s2", "b2", "b1"]);
  });
  it("à égalité de note, la meilleure est celle que le pack a désignée", () => {
    expect(plan(["g2", "g3"], [], "g3").cards[0]!.card.id).toBe("g3");
    expect(plan(["g2", "g3"], [], "g2").cards[0]!.card.id).toBe("g2");
  });
  it("une « meilleure carte » abîmée dans la sauvegarde ne prend pas la place de l'Élite", () => {
    expect(plan(["b1", "e1"], [], "b1").cards[0]!.card.id).toBe("e1");
  });
  it("les indices pour un Or ou un Élite seulement", () => {
    expect(plan(["b1", "e1"]).hero).toBe(true);
    expect(plan(["b1", "g1"]).hero).toBe(true);
    expect(plan(["b1", "s1", "b2"]).hero).toBe(false);
  });
  it("les cartes sortent une à une, de la plus faible à la meilleure ; un Or ou un Élite en dernier sort après ses indices", () => {
    const p = plan(["b1", "e1", "g1", "s1", "e2", "g2"]);
    expect(names(p, p.out)).toEqual(["b1", "s1", "g1", "g2", "e1"]);
    expect(p.cards[0]!.card.id).toBe("e2");
  });
  it("sans Or, la meilleure sort simplement la dernière", () => {
    const p = plan(["s1", "b1", "b2"]);
    expect(names(p, p.out)).toEqual(["b1", "b2", "s1"]);
  });
  it("une carte seule", () => {
    expect(plan(["e1"]).out).toEqual([]);
    expect(plan(["b1"]).out).toEqual([0]);
  });
  it("marque les doublons et leur prix, et compte les pièces", () => {
    const p = plan(["b1", "e1", "g1"], ["g1", "b1"]);
    expect(p.cards.map((c) => c.sale)).toEqual([null, quickSellValue(cat.byId.get("g1")!), quickSellValue(cat.byId.get("b1")!)]);
    expect(p.coins).toBe(quickSellValue(cat.byId.get("g1")!) + quickSellValue(cat.byId.get("b1")!));
  });
  it("un identifiant hérité d'Object n'est pas un doublon", () => {
    const odd = indexCatalog({ version: "t", cards: [card("toString", 0, 55)], clubs: {}, leagues: {}, nations: {}, backdrops: [] });
    expect(planOpening(pack(["toString"]), {}, odd).cards[0]!.sale).toBeNull();
  });
  it("une carte sortie du catalogue est ignorée", () => {
    expect(plan(["b1", "disparue", "e1"]).cards.map((c) => c.card.id)).toEqual(["e1", "b1"]);
    expect(plan(["disparue"]).cards).toEqual([]);
  });
  it("les seize cartes de bienvenue : quinze sortent une à une, puis l'Or avec ses indices", () => {
    const s = newSave(7);
    const p = planOpening(buyPack(s, "bienvenue", packRng(s), real, 0).pending[0]!, {}, real);
    expect(p.hero).toBe(true);
    expect(p.out).toEqual(Array.from({ length: 15 }, (_, i) => 15 - i));
  });
  it("annonce exactement ce que la révélation donnera, sur 300 packs", () => {
    let s: Save = { ...newSave(42), coins: 1e7 };
    for (let i = 0; i < 300; i++) {
      s = i % 5 ? buyPack(s, i % 2 ? "classique" : "sport", packRng(s), real, i) : claimFreePack(s, packRng(s), real, new Date(2027, 0, i + 1));
      const waiting = s.pending[0]!;
      const p = planOpening(waiting, s.owned, real);
      const { save, duplicates, coins } = revealPack(s, waiting.id, real);
      expect(p.coins).toBe(coins);
      expect(p.cards.filter((c) => c.sale !== null).map((c) => c.card.id).sort()).toEqual([...duplicates].sort());
      expect(p.cards[0]!.card.id).toBe(waiting.best);
      s = save;
    }
  });
});
