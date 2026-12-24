import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { reachableChemistry } from "./reach";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
/** The league of the catalogue with the most cards. */
const league = [...new Set(cat.cards.map((c) => c.league))]
  .map((l) => cat.cards.filter((c) => c.league === l))
  .reduce((a, b) => (b.length > a.length ? b : a));

describe("le collectif que les cartes d'un club peuvent atteindre", () => {
  it("est haut quand elles sont du même championnat, nul sans cartes", () => {
    expect(reachableChemistry(league, "4-3-3", 30)).toBeGreaterThanOrEqual(30);
    expect(reachableChemistry([], "4-3-3", 30)).toBe(0);
    expect(reachableChemistry(league.slice(0, 2), "4-3-3", 30)).toBeLessThan(25);
  });

  it("les trouve parmi beaucoup d'autres", () => {
    const strangers = cat.cards.filter((c) => c.league !== league[0]!.league).slice(0, 200);
    expect(reachableChemistry([...strangers, ...league.slice(0, 40)], "4-3-3", 30)).toBeGreaterThanOrEqual(30);
  });
});
