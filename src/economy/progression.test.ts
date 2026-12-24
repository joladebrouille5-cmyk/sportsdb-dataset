import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { simulateProgression } from "./progression";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

describe("la progression d'un joueur régulier", () => {
  it("donne un premier Élite en une semaine et un onze Or en deux", { timeout: 60_000 }, () => {
    const report = simulateProgression(60, 14, 1, cat);
    expect(report.days).toBe(14);
    expect(report.firstEliteByDay).toHaveLength(15);
    expect(report.firstEliteByDay[0]).toBe(0);
    expect(report.firstEliteByDay[7]).toBeGreaterThanOrEqual(0.8);
    expect(report.allGoldByDay[14]).toBeGreaterThanOrEqual(0.8);
  });
});
