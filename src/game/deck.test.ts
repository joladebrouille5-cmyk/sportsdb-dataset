import { describe, expect, it } from "vitest";
import raw from "../../public/data/cards.json";
import { makeCatalog } from "./cards";
import { CURVE, completeDeck, deckAdvice } from "./deck";
import { DECK_SIZE } from "./constants";
import type { Card } from "./types";

const cat = makeCatalog(structuredClone(raw as unknown as Card[]));
const pool = cat.cards.filter((c) => c.sport === "mma");

describe("deck help", () => {
  it("completes a deck without removing the chosen cards, following the curve", () => {
    const six = pool.filter((c) => c.cost === 6).slice(0, 2).map((c) => c.id);
    const d = completeDeck(six, pool);
    expect(d).toHaveLength(DECK_SIZE);
    expect(new Set(d).size).toBe(DECK_SIZE);
    expect(d.slice(0, 2)).toEqual(six);
    const costs = d.map((id) => cat.byId.get(id)!.cost);
    // the gaps of the curve are filled first: the cheap costs get their target count
    for (const k of [1, 2, 3]) expect(costs.filter((c) => c === k).length, `coût ${k}`).toBeGreaterThanOrEqual(CURVE[k]);
  });

  it("a full deck stays as it is", () => {
    const full = pool.slice(0, DECK_SIZE).map((c) => c.id);
    expect(completeDeck(full, pool)).toEqual(full);
  });

  it("warns about a deck that cannot open the match or is too expensive", () => {
    const heavy = pool.filter((c) => c.cost >= 5).slice(0, DECK_SIZE);
    const texts = deckAdvice(heavy).map((a) => a.text);
    expect(texts.some((t) => t.includes("tours 1 et 2"))).toBe(true);
    expect(texts.some((t) => t.includes("Coût moyen"))).toBe(true);
    const fine = completeDeck([], pool).map((id) => cat.byId.get(id)!);
    expect(deckAdvice(fine).every((a) => a.level === "tip")).toBe(true);
  });
});
