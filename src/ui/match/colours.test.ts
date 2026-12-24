import { describe, expect, it } from "vitest";
import { contrast, CREST_COLORS, randomCrest, type Crest } from "../../club/crest";
import { makeRng } from "../../core/rng";
import { apart, matchColours } from "./colours";

const crest = (c1: string, c2: string, c3 = c2): Crest => ({ shape: "ecu", pattern: "uni", c1, c2, c3, mono: "AB", stars: 0 });

describe("matchColours", () => {
  it("chaque club joue dans sa couleur quand elles se distinguent", () => {
    const [home, away] = matchColours(crest("#c8102e", "#f7f5f0"), crest("#1d4ed8", "#ffd100"));
    expect([home.main, home.trim]).toEqual(["#c8102e", "#f7f5f0"]);
    expect([away.main, away.trim]).toEqual(["#1d4ed8", "#ffd100"]);
  });

  it("deux fois la même couleur : le visiteur prend sa seconde couleur", () => {
    const [home, away] = matchColours(crest("#c8102e", "#f7f5f0"), crest("#c8102e", "#0b1f4d"));
    expect(home.main).toBe("#c8102e");
    expect([away.main, away.trim]).toEqual(["#0b1f4d", "#c8102e"]);
  });

  it("deux clubs aux mêmes couleurs : le visiteur sort son maillot de rechange", () => {
    const [home, away] = matchColours(crest("#c8102e", "#f7f5f0"), crest("#c8102e", "#c8102e"));
    expect(apart(home.main, away.main)).toBe(true);
  });

  it("toujours deux camps distincts, et un texte lisible sur chacun", () => {
    const rng = makeRng(20);
    for (let i = 0; i < 400; i++) {
      const [home, away] = matchColours(randomCrest(rng, "AB"), randomCrest(rng, "CD"));
      expect(apart(home.main, away.main)).toBe(true);
      for (const side of [home, away]) {
        expect(contrast(side.ink, side.main)).toBeGreaterThanOrEqual(3);
        expect(side.trim).not.toBe(side.main);
      }
    }
    // Close shades of the palette are told as close: navy and black, the two greens.
    expect(apart("#0b1f4d", "#121212")).toBe(false);
    expect(apart("#00843d", "#0b4f30")).toBe(false);
    expect(CREST_COLORS.filter((c) => apart(c, "#f7f5f0")).length).toBe(CREST_COLORS.length - 1);
  });
});
