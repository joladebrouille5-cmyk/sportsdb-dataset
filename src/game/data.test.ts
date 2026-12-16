import { describe, expect, it } from "vitest";
import raw from "../../public/data/cards.json";
import { makeCatalog } from "./cards";
import { autoDeck } from "./deck";
import type { Card } from "./types";

const cards = raw as unknown as Card[];

describe("public/data/cards.json (v2)", () => {
  it("v2 schema on every card, no trace of the v1 stats array", () => {
    expect(cards).toHaveLength(1800);
    for (const c of cards) {
      expect(Object.keys(c.stats).sort()).toEqual(["PUI", "TEC", "VIT"]);
      expect(c.note).toBeGreaterThanOrEqual(45);
      expect(c.note).toBeLessThanOrEqual(97);
      expect(c.cost).toBeGreaterThanOrEqual(1);
      expect(c.cost).toBeLessThanOrEqual(6);
      expect(c.rarity === 0 ? c.ability === null : c.ability != null).toBe(true);
    }
  });

  it("every ability maps to an engine rule", () => {
    const cat = makeCatalog(structuredClone(cards));
    const missing = cat.cards.filter((c) => c.ability && !c.ab).map((c) => `${c.id} ${c.ability!.name}`);
    expect(missing).toEqual([]);
  });

  it("autoDeck over the whole catalogue gives a 12-card deck with one cost-6 card", () => {
    const cat = makeCatalog(structuredClone(cards));
    const d = autoDeck(cat.cards);
    expect(new Set(d).size).toBe(12);
    expect(d.filter((id) => cat.byId.get(id)!.cost === 6)).toHaveLength(1);
  });
});
