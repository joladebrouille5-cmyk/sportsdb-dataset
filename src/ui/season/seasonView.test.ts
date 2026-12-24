import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { indexCatalog } from "../../data/catalog";
import type { RawCatalog } from "../../data/types";
import { newSeason, standings } from "../../modes/season";
import { closingLine, ordinal, standingsAfter, verdictOf, zonesOf } from "./seasonView";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const season = newSeason(10, 1, 1, cat);

describe("les lignes du classement", () => {
  it("montée et relégation au milieu de l'échelle, un titre et pas de montée en Division 1, pas de relégation en Division 10", () => {
    expect(zonesOf(5)).toEqual([{ after: 2, kind: "up" }, { after: 4, kind: "down" }]);
    expect(zonesOf(1)).toEqual([{ after: 1, kind: "title" }, { after: 4, kind: "down" }]);
    expect(zonesOf(10)).toEqual([{ after: 2, kind: "up" }]);
  });
});

describe("la fin de saison", () => {
  it("titre, montée, maintien ou relégation", () => {
    expect(verdictOf(1, { rank: 1, move: 0 })).toBe("title");
    expect(verdictOf(1, { rank: 2, move: 0 })).toBe("stay");
    expect(verdictOf(5, { rank: 1, move: 1 })).toBe("up");
    expect(verdictOf(10, { rank: 6, move: 0 })).toBe("stay");
    expect(verdictOf(5, { rank: 6, move: -1 })).toBe("down");
  });

  it("une phrase qui regarde devant, sans point d'exclamation", () => {
    expect(closingLine("up", 9)).toBe("La Division 8 t’attend.");
    expect(closingLine("down", 8)).toBe("Une saison pour revenir en Division 8.");
    expect(closingLine("stay", 1)).toBe("Le titre se jouera la saison prochaine.");
    expect(closingLine("stay", 10)).toBe("La montée se jouera la saison prochaine.");
    expect(closingLine("title", 1)).toBe("Le titre est à défendre.");
  });

  it("« 1er », puis « 2e »", () => {
    expect([1, 2, 6].map(ordinal)).toEqual(["1er", "2e", "6e"]);
  });
});

describe("le classement d'avant", () => {
  it("ne compte que les journées demandées", () => {
    const played = { ...season, round: 3, fixtures: season.fixtures.map((f) => (f.round <= 2 ? { ...f, score: [1, 0] as [number, number] } : f)) };
    expect(standingsAfter(played, 2)).toEqual(standings(played));
    expect(standingsAfter(played, 1).map((r) => r.p)).toEqual(Array(6).fill(1));
    expect(standingsAfter(played, 0)).toEqual(standings(season));
  });
});
