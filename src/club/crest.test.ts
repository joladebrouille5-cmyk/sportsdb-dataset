import { describe, expect, it } from "vitest";
import { makeRng } from "../core/rng";
import type { Catalog, ClubInfo } from "../data/catalog";
import raw from "../../public/data/foot.json";
import {
  cleanClubName, CLUB_SUGGESTIONS, contrast, CREST_COLOR_NAMES, CREST_COLORS, CREST_PATTERNS, CREST_SHAPES,
  monogram, needsKeyline, paint, randomCrest, shortName, validateClubName,
} from "./crest";

const catalog = raw as unknown as Catalog;
const clubs = Object.values(raw.clubs) as ClubInfo[];

describe("monogram", () => {
  it.each([
    ["FC Omnisport", "FCO"],
    ["Racing Albi", "RA"],
    ["Étoile Sportive de Saint-Malo", "ESS"],
    ["AS La Roche-sur-Yon", "ASR"],
    ["Olympique d'Épinal", "OE"],
  ])("%s donne %s", (name, expected) => expect(monogram(name)).toBe(expected));

  it("écrit toujours quelque chose, même d'un nom fait d'articles", () => {
    expect(monogram("Le La")).toBe("LL");
    expect(monogram("  ")).toBe("");
  });
});

describe("shortName", () => {
  it.each([
    ["FC Omnisport", "OMN"],
    ["Racing Albi", "ALB"],
    ["AS Saint-Malo", "STM"],
    ["US Sainte-Geneviève", "STG"],
    ["Étoile de Sète", "ETO"],
    ["Stade de la Côte d'Opale", "COT"],
    ["FC Le Mans", "MAN"],
    // Only club words: they are all there is.
    ["Union Sporting", "UNI"],
    // Too short: the next letters of the name complete it.
    ["AS Eu", "EUA"],
    ["Ey Or", "EYO"],
    ["Ay", "AYX"],
  ])("%s donne %s", (name, expected) => expect(shortName(name)).toBe(expected));

  it("donne 3 signes pour chaque club du catalogue et chaque suggestion", () => {
    for (const name of [...clubs.map((c) => c.name), ...CLUB_SUGGESTIONS]) {
      expect(shortName(name), name).toMatch(/^[A-Z0-9]{3}$/);
      expect(monogram(name).length, name).toBeGreaterThan(0);
    }
  });
});

describe("validateClubName", () => {
  it("accepte un nom avec accents, traits d'union, apostrophes, points et esperluette", () => {
    for (const name of ["AS Sète", "Saint-Cyr", "L'Étoile d’Or", "F.C. Gap & Co", "Ry", "x".repeat(24)]) {
      expect(validateClubName(name, catalog), name).toBeNull();
    }
  });

  it("refuse le vide, le trop court, le trop long et les signes étrangers", () => {
    expect(validateClubName("   ", catalog)).toBe("Donne un nom à ton club.");
    expect(validateClubName("A", catalog)).toBe("2 lettres au moins.");
    expect(validateClubName("x".repeat(25), catalog)).toBe("24 lettres au plus.");
    for (const name of ["Albi!", "FC 🙂", "a_b", "Спартак", "- -"]) {
      expect(validateClubName(name, catalog), name).toBe("Lettres, chiffres et traits d’union seulement.");
    }
  });

  it("compte les signes après avoir réduit les espaces", () => {
    expect(validateClubName(`  ${"x".repeat(12)}     ${"y".repeat(11)}  `, catalog)).toBeNull();
    expect(cleanClubName("  AS   Vannes ")).toBe("AS Vannes");
  });

  it("refuse le nom d'un club du catalogue, sans regarder accents, casse ni ponctuation", () => {
    for (const name of ["Real Madrid", "real  MADRID", "Atletico Madrid", "Paris Saint Germain", "Koln", "Malaga."]) {
      expect(validateClubName(name, catalog), name).toBe("Ce club existe déjà.");
    }
  });

  it("accepte chaque suggestion", () => {
    expect(CLUB_SUGGESTIONS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(CLUB_SUGGESTIONS).size).toBe(CLUB_SUGGESTIONS.length);
    for (const name of CLUB_SUGGESTIONS) expect(validateClubName(name, catalog), name).toBeNull();
  });
});

describe("randomCrest", () => {
  const draws = Array.from({ length: 1000 }, (_, i) => randomCrest(makeRng(i), "FCO"));

  it("ne donne jamais deux fois la même couleur au fond et au motif, et garde les lettres lisibles", () => {
    for (const c of draws) {
      expect(c.c1).not.toBe(c.c2);
      expect(contrast(c.c3, c.c1)).toBeGreaterThanOrEqual(3);
      expect([c.c1, c.c2, c.c3].every((x) => CREST_COLORS.includes(x))).toBe(true);
      expect(c.stars).toBe(0);
      expect(c.mono).toBe("FCO");
    }
  });

  it("tire toutes les formes, tous les motifs et toutes les couleurs, et la même chose d'une même graine", () => {
    expect(new Set(draws.map((c) => c.shape)).size).toBe(CREST_SHAPES.length);
    expect(new Set(draws.map((c) => c.pattern)).size).toBe(CREST_PATTERNS.length);
    expect(new Set(draws.map((c) => c.c1)).size).toBe(CREST_COLORS.length);
    expect(randomCrest(makeRng(7), "A")).toEqual(randomCrest(makeRng(7), "A"));
  });

  it("a 14 couleurs de maillot, chacune avec son nom", () => {
    expect(CREST_COLORS).toHaveLength(14);
    expect(new Set(CREST_COLOR_NAMES).size).toBe(14);
  });
});

describe("paint", () => {
  const [red, , , yellow, , , , , , , , , white] = CREST_COLORS as unknown as string[];
  const crest = { ...randomCrest(makeRng(1), "FCO"), c1: red!, c2: white!, c3: white! };

  it("échange le fond et le motif quand on donne à l'un la couleur de l'autre", () => {
    const next = paint(crest, "c2", red!);
    expect([next.c1, next.c2]).toEqual([white, red]);
  });

  it("change les lettres qu'on ne lirait plus sur le nouveau fond", () => {
    const next = paint(crest, "c1", yellow!);
    expect(next.c1).toBe(yellow);
    expect(contrast(next.c3, next.c1)).toBeGreaterThanOrEqual(3);
  });

  it("garde les lettres qu'on lit encore, et refuse celles qu'on ne lirait pas", () => {
    expect(paint(crest, "c2", yellow!).c3).toBe(white);
    expect(paint(crest, "c3", red!)).toBe(crest);
    expect(paint(crest, "c3", yellow!).c3).toBe(yellow);
  });
});

describe("needsKeyline", () => {
  const crest = { shape: "ecu", pattern: "bande", c1: "#f7f5f0", c2: "#c8102e", c3: "#121212", mono: "X", stars: 0 } as const;
  it("cerne un bord noir ou marine, qui se perd sur le fond", () => {
    expect(needsKeyline(crest)).toBe(true);
    expect(needsKeyline({ ...crest, c3: "#0b1f4d" })).toBe(true);
  });
  it("laisse un bord clair ou vif tel quel", () => {
    for (const c3 of ["#f7f5f0", "#ffd100", "#c8102e", "#1d4ed8"]) expect(needsKeyline({ ...crest, c3 })).toBe(false);
  });
  it("regarde la seconde couleur d'un champ uni, qui en fait le bord", () => {
    expect(needsKeyline({ ...crest, pattern: "uni", c2: "#f7f5f0" })).toBe(false);
    expect(needsKeyline({ ...crest, pattern: "uni", c2: "#121212", c3: "#f7f5f0" })).toBe(true);
  });
});
