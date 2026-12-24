import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { squadChemistry } from "../club/chemistry";
import { monogram, shortName } from "../club/crest";
import { FORMATIONS } from "../club/formations";
import { isComplete, squadNote } from "../club/squad";
import { makeRng } from "../core/rng";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { clubForms } from "../match/sports/foot/french";
import { clubNames, makeAiClub } from "./aiclubs";
import { TOWNS } from "./towns";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);

const words = (text: string) =>
  ` ${text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

describe("les villes", () => {
  it("au moins 150, toutes différentes", () => {
    expect(TOWNS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(TOWNS.map((t) => words(t.name))).size).toBe(TOWNS.length);
  });

  it("aucune n'apparaît dans le nom d'un club du catalogue", () => {
    const clubs = Object.values(cat.clubs).map((c) => words(c.name));
    const found = TOWNS.filter((t) => clubs.some((c) => c.includes(words(t.name))));
    expect(found).toEqual([]);
  });

  it("chaque nom de club tient en 22 signes et prend le bon article", () => {
    const article: Record<string, string> = {
      FC: "le ", RC: "le ", SC: "le ", CD: "le ", CF: "le ", SV: "le ", TSV: "le ", VfB: "le ", KV: "le ", RFC: "le ",
      VV: "le ", GD: "le ", Racing: "le ", Real: "le ", AS: "l’", US: "l’", AC: "l’", UD: "l’",
    };
    for (const town of TOWNS) {
      const names = clubNames(town);
      expect(names.length, town.name).toBeGreaterThan(1);
      for (const name of names) {
        expect([...name].length, name).toBeLessThanOrEqual(22);
        const first = name.split(" ")[0]!;
        // English clubs end with their form and take no article.
        const wanted = town.country === "en" ? "" : article[first];
        expect(wanted, name).toBeDefined();
        expect(clubForms(name).name, name).toBe(wanted + name);
      }
    }
  });

  it("aucun club ne porte un nom de stade", () => {
    expect(TOWNS.flatMap(clubNames).filter((n) => /^Stade\b/.test(n))).toEqual([]);
  });

  it("« KV » ne va qu'aux villes flamandes", () => {
    const names = (name: string) => clubNames(TOWNS.find((t) => t.name === name)!);
    expect(names("Hasselt")).toContain("KV Hasselt");
    for (const town of ["Namur", "Huy", "Arlon", "Dinant"]) expect(names(town)).not.toContain(`KV ${town}`);
  });

  it("les formes anglaises suivent la ville, et « City » ne va qu'aux villes qui le sont", () => {
    const names = (name: string) => clubNames(TOWNS.find((t) => t.name === name)!);
    expect(names("Kendal")).toContain("Kendal Town");
    expect(names("Kendal")).not.toContain("Kendal City");
    expect(names("Winchester")).toContain("Winchester City");
    expect(names("Winchester")).not.toContain("Winchester Town");
  });
});

describe("un club de l'ordinateur", () => {
  const club = makeAiClub(makeRng(7), 72, cat, new Set());

  it("a un onze complet, sa note, sa vedette et son blason", () => {
    expect(isComplete(club.squad)).toBe(true);
    expect(club.squad.bench.every((id) => id !== null)).toBe(true);
    expect(club.note).toBe(squadNote(club.squad, cat));
    expect(Math.abs(club.note - 72)).toBeLessThanOrEqual(1);
    const notes = club.squad.xi.map((id) => cat.byId.get(id!)!.note);
    expect(cat.byId.get(club.star)!.note).toBe(Math.max(...notes));
    expect(club.squad.xi).toContain(club.star);
    const town = TOWNS.find((t) => clubNames(t).includes(club.name))!;
    expect(club.short).toBe(shortName(town.name));
    expect(club.crest.mono).toBe(monogram(club.name));
    expect(club.id).not.toBe("user");
  });

  it("a un collectif et des joueurs d'au moins 5 clubs, gardien dans les buts", () => {
    const xi = club.squad.xi.map((id) => cat.byId.get(id!)!);
    expect(squadChemistry(club.squad, cat).total).toBeGreaterThanOrEqual(30);
    expect(squadChemistry(club.squad, cat).total).toBeLessThanOrEqual(80);
    expect(new Set(xi.map((c) => c.club)).size).toBeGreaterThanOrEqual(5);
    expect(xi.map((c) => c.pos === "G")).toEqual([true, ...Array(10).fill(false)]);
  });

  it("ne fait jamais reculer un attaquant en défense, même au sommet", () => {
    for (let seed = 0; seed < 40; seed++) {
      const used = new Set<string>();
      for (const target of [90, 88, 87, 86, 84]) {
        const { squad } = makeAiClub(makeRng(seed * 10 + target), target, cat, used);
        squad.xi.forEach((id, i) => {
          if (!["DD", "DC", "DG"].includes(FORMATIONS[squad.formation][i]!.pos)) return;
          expect(["AD", "AG", "BU"], cat.byId.get(id!)!.name).not.toContain(cat.byId.get(id!)!.pos);
        });
      }
    }
  });

  it("se tire pareil avec la même graine", () => {
    expect(makeAiClub(makeRng(7), 72, cat, new Set())).toEqual(club);
  });
});
