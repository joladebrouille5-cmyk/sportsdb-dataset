/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { STAT_LABELS, type RawCatalog } from "../../data/catalog";
import { cardName, imageCap, nameSize, nameWidth, shortLabel, splitName, type CardSize } from "./CardView";
import { miniName } from "./MiniCard";

const { cards } = JSON.parse(
  readFileSync(resolve(process.cwd(), "public/data/foot.json"), "utf-8"),
) as RawCatalog;

describe("imageCap", () => {
  it("keeps a photo at 1.25 times its size on the densities of phones", () => {
    expect(imageCap(360, 2)).toBe(225);
    expect(imageCap(500, 3)).toBe(208);
    expect(imageCap(360, 3)).toBe(150);
  });

  it("never goes above the limit, room for the tilt included", () => {
    for (const natural of [160, 360, 500, 700]) {
      for (const dpr of [1, 1.5, 2, 2.625, 2.75, 3, 3.5]) {
        for (const room of [1, 1.04]) {
          const cap = imageCap(natural, dpr, room);
          expect(cap * room * dpr).toBeLessThanOrEqual(natural * 1.25);
          expect((cap + 1) * room * dpr).toBeGreaterThan(natural * 1.25);
        }
      }
    }
  });
});

describe("splitName", () => {
  it("puts the first name above the short one", () => {
    expect(splitName({ name: "Harry Kane", short: "Kane" })).toEqual({ first: "Harry", last: "Kane" });
    expect(splitName({ name: "Ransford-Yeboah Königsdörffer", short: "Königsdörffer" })).toEqual({
      first: "Ransford-Yeboah",
      last: "Königsdörffer",
    });
  });

  it("writes in full a first name the short one abridges", () => {
    expect(splitName({ name: "Nico Williams", short: "N. Williams" })).toEqual({ first: "Nico", last: "Williams" });
  });

  it("writes once a name that is the same in both", () => {
    expect(splitName({ name: "Pedri", short: "Pedri" })).toEqual({ first: null, last: "Pedri" });
  });

  it("puts the full name above a short one it does not end with", () => {
    expect(splitName({ name: "Bernardo Silva", short: "Bernardo" })).toEqual({
      first: "Bernardo Silva",
      last: "Bernardo",
    });
    // The end of a word is not a name.
    expect(splitName({ name: "Zinedine", short: "Dine" })).toEqual({ first: "Zinedine", last: "Dine" });
  });
});

describe("nameSize", () => {
  it("keeps a short name at the largest size and shrinks a long one to its room", () => {
    expect(nameSize("Kane", 14, 85)).toBe(14);
    const long = nameSize("Nicolussi Caviglia", 14, 85);
    expect(long).toBeLessThan(14);
    expect(long * nameWidth("Nicolussi Caviglia")).toBeLessThanOrEqual(85);
  });

  it("measures capitals, whose accents take no room", () => {
    expect(nameWidth("Dembélé")).toBeCloseTo(nameWidth("DEMBELE"), 6);
  });
});

describe("cardName", () => {
  /** The narrowest a card of each size is shown, in pixels. */
  const NARROWEST: Record<CardSize, number> = { s: 104, m: 160, l: 280 };

  it.each(["s", "m", "l"] as const)("writes every name of the catalogue whole, 11 px or more, at size %s", (size) => {
    for (const card of cards) {
      const { last, fontSize } = cardName(card, size);
      expect(card.short.endsWith(last), card.id).toBe(true);
      expect(fontSize * nameWidth(last), card.id).toBeLessThanOrEqual(85);
      expect((fontSize / 100) * NARROWEST[size], `${card.id} ${card.short}`).toBeGreaterThanOrEqual(11);
    }
  });
});

describe("shortLabel", () => {
  it("keeps the three stats of every sport apart in three letters", () => {
    expect(STAT_LABELS.foot.map(shortLabel)).toEqual(["Att", "Cré", "Déf"]);
    for (const labels of Object.values(STAT_LABELS)) {
      const short = labels.map(shortLabel);
      expect(new Set(short).size, labels.join()).toBe(3);
      for (const s of short) expect(s, labels.join()).toMatch(/^\p{L}{3}$/u);
    }
  });
});

describe("miniName", () => {
  it("fits every name of the catalogue on a card 64 px wide, at 11 px or more", () => {
    for (const { id, short } of cards) {
      const { size, squeeze } = miniName(short);
      const px = Math.max(11, (size / 100) * 64);
      for (const word of short.split(/[ -]/)) {
        expect(nameWidth(word) * px * squeeze, `${id} ${short}`).toBeLessThanOrEqual(64);
      }
      // A name is never condensed to the point of looking like another typeface.
      expect(squeeze, `${id} ${short}`).toBeGreaterThan(0.85);
    }
  });

  it("condenses only a single word too long for the narrowest card", () => {
    expect(miniName("Kane").squeeze).toBe(1);
    expect(miniName("Nicolussi Caviglia").squeeze).toBe(1);
    expect(miniName("Königsdörffer").squeeze).toBeLessThan(1);
  });
});
