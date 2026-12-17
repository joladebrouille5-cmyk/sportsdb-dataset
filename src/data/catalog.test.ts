/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  indexCatalog,
  loadCatalog,
  RARITY_NAMES,
  STAT_LABELS,
  type Card,
  type RawCatalog,
} from "./catalog";

const raw = JSON.parse(
  readFileSync(resolve(process.cwd(), "public/data/foot.json"), "utf-8"),
) as RawCatalog;
const catalog = indexCatalog(raw);

function sortedByNoteThenName(list: Card[]): boolean {
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1];
    const b = list[i];
    if (a.note < b.note) return false;
    if (a.note === b.note && a.name.localeCompare(b.name, "fr") > 0) return false;
  }
  return true;
}

describe("indexCatalog", () => {
  it("indexe toutes les cartes par id", () => {
    expect(catalog.byId.size).toBe(raw.cards.length);
    for (const c of raw.cards) expect(catalog.byId.get(c.id)).toBe(c);
  });

  it("référence des clubs et des nations existants", () => {
    for (const c of raw.cards) {
      expect(catalog.clubs[c.club], c.id).toBeDefined();
      expect(catalog.nations[c.nation], c.id).toBeDefined();
    }
  });

  it("compte au moins 150 gardiens", () => {
    expect(catalog.byPos.get("G")!.length).toBeGreaterThanOrEqual(150);
  });

  it("donne au moins 5 cartes à chaque club, et 16 à 95 % d'entre eux", () => {
    const ids = Object.keys(catalog.clubs);
    const counts = ids.map((id) => catalog.byClub.get(id)?.length ?? 0);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(5);
    const big = counts.filter((n) => n >= 16).length;
    expect(big / ids.length).toBeGreaterThanOrEqual(0.95);
  });

  it("trie chaque liste par note décroissante puis nom", () => {
    for (const list of catalog.byClub.values()) expect(sortedByNoteThenName(list)).toBe(true);
    for (const list of catalog.byPos.values()) expect(sortedByNoteThenName(list)).toBe(true);
    for (const list of catalog.byRarity.values()) expect(sortedByNoteThenName(list)).toBe(true);
  });

  it("range chaque carte dans la bonne rareté", () => {
    for (const [r, list] of catalog.byRarity) for (const c of list) expect(c.rarity).toBe(r);
    const total = [...catalog.byRarity.values()].reduce((n, l) => n + l.length, 0);
    expect(total).toBe(raw.cards.length);
  });

  it("ne modifie pas l'ordre des cartes d'origine", () => {
    const copy = raw.cards.map((c) => c.id);
    indexCatalog(raw);
    expect(raw.cards.map((c) => c.id)).toEqual(copy);
  });
});

describe("constantes", () => {
  it("couvre les 7 sports", () => {
    expect(Object.keys(STAT_LABELS).sort()).toEqual(
      ["basket", "catch", "combat", "cyclisme", "f1", "foot", "tennis"],
    );
    expect(STAT_LABELS.foot).toEqual(["Attaque", "Création", "Défense"]);
    expect(STAT_LABELS.f1).toEqual(["Qualif", "Course", "Gestion des pneus"]);
  });

  it("nomme les raretés", () => {
    expect(RARITY_NAMES).toEqual(["Bronze", "Argent", "Or", "Élite"]);
  });
});

describe("loadCatalog", () => {
  it("charge et indexe le JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => raw });
    vi.stubGlobal("fetch", fetchMock);
    const c = await loadCatalog();
    expect(fetchMock).toHaveBeenCalledWith("data/foot.json");
    expect(c.byId.size).toBe(raw.cards.length);
    vi.unstubAllGlobals();
  });

  it("échoue avec le statut HTTP", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    await expect(loadCatalog()).rejects.toThrow(/404/);
    vi.unstubAllGlobals();
  });
});
