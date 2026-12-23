import { describe, expect, it } from "vitest";
import { contrast, type ClubProfile } from "../club/crest";
import { SAVE_VERSION, SaveError, exportSave, importSave, migrate, newSave } from "./save";

const CLUB: ClubProfile = {
  name: "Racing Albi",
  short: "ALB",
  crest: { shape: "rond", pattern: "rayures", c1: "#c8102e", c2: "#121212", c3: "#f7f5f0", mono: "RA", stars: 2 },
  founded: 1766000000000,
};

describe("save", () => {
  it("migrate(newSave(0)) rend la même sauvegarde", () => {
    expect(migrate(newSave(0))).toEqual(newSave(0));
  });
  it("migrate répare coins", () => {
    const s = migrate({ v: 1, coins: "x" });
    expect(s.coins).toBe(1000);
    expect(s.settings).toEqual(newSave(s.createdAt).settings);
  });
  it("migrate borne et nettoie", () => {
    const s = migrate({ v: 1, coins: -5, settings: { sfx: 3 }, owned: { a: { at: 1, seen: "x" }, b: 4 }, junk: 1 });
    expect(s.coins).toBe(0);
    expect(s.settings.sfx).toBe(1);
    expect(s.owned).toEqual({ a: { at: 1, seen: false } });
    expect("junk" in s).toBe(false);
    expect(s.v).toBe(SAVE_VERSION);
  });
  it("migrate refuse l'inutilisable", () => {
    expect(() => migrate("garbage")).toThrow(SaveError);
    expect(() => migrate(null)).toThrow(SaveError);
    expect(() => migrate({ coins: 3 })).toThrow(SaveError);
    expect(() => migrate({ v: SAVE_VERSION + 1 })).toThrow(SaveError);
  });
  it("export puis import rend la même sauvegarde", () => {
    const s = { ...newSave(5), coins: 42, owned: { "é-1": { at: 9, seen: true } } };
    expect(importSave(exportSave(s))).toEqual(s);
  });
  it("un texte modifié d'un caractère est refusé", () => {
    const t = exportSave(newSave(5));
    const i = Math.floor(t.length / 2);
    const bad = t.slice(0, i) + (t[i] === "A" ? "B" : "A") + t.slice(i + 1);
    expect(() => importSave(bad)).toThrow(SaveError);
    expect(() => importSave("%%%")).toThrow(SaveError);
  });
  it("un club neuf n'existe pas, et un club fondé survit à l'aller-retour", () => {
    expect(newSave(0).club).toBeNull();
    const s = { ...newSave(5), club: CLUB };
    expect(importSave(exportSave(s))).toEqual(s);
  });
  it("répare un blason abîmé champ par champ", () => {
    const crest = { shape: "triangle", pattern: "pois", c1: "#1d4ed8", c2: "bleu", c3: 12, mono: "", stars: 9 };
    const s = migrate({ ...newSave(5), club: { ...CLUB, short: "x", crest, founded: "hier" } });
    expect(s.club).toEqual({
      name: CLUB.name,
      short: "ALB",
      crest: { shape: "ecu", pattern: "uni", c1: "#1d4ed8", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RA", stars: 0 },
      founded: 5,
    });
    expect(migrate({ ...newSave(5), club: { name: "Racing Albi" } }).club?.crest.shape).toBe("ecu");
  });
  it("répare les couleurs qui se confondent", () => {
    const crest = { ...CLUB.crest, c1: "#f7f5f0", c2: "#f7f5f0", c3: "#f7f5f0" };
    const repaired = migrate({ ...newSave(5), club: { ...CLUB, crest } }).club!.crest;
    expect(repaired.c2).not.toBe(repaired.c1);
    expect(contrast(repaired.c3, repaired.c1)).toBeGreaterThanOrEqual(3);
  });
  it("une sauvegarde neuve a un 4-3-3 vide", () => {
    expect(newSave(0).squads.foot).toEqual({ formation: "4-3-3", xi: Array(11).fill(null), bench: Array(5).fill(null) });
  });
  it("une équipe composée survit à l'aller-retour", () => {
    const foot = { formation: "3-5-2" as const, xi: ["a", ...Array(9).fill(null), "b"], bench: [null, "c", null, null, null] };
    const s = { ...newSave(5), squads: { foot } };
    expect(importSave(exportSave(s))).toEqual(s);
  });
  it("répare une équipe abîmée sans perdre le reste", () => {
    const foot = { formation: "2-3-5", xi: ["a", 4, "a", "b"], bench: ["b", "c", "", "d", "e", "f", "g"] };
    const s = migrate({ ...newSave(5), coins: 77, squads: { foot } });
    expect(s.squads.foot).toEqual({
      formation: "4-3-3",
      xi: ["a", null, null, "b", ...Array(7).fill(null)],
      bench: [null, "c", null, "d", "e"],
    });
    expect(s.coins).toBe(77);
    for (const squads of [undefined, 3, {}, { foot: [] }, { foot: { xi: "a" } }]) {
      expect(migrate({ ...newSave(5), squads }).squads).toEqual(newSave(5).squads);
    }
  });
  it("oublie un club sans nom, sans perdre le reste", () => {
    for (const club of [undefined, 3, {}, { ...CLUB, name: "   " }, { ...CLUB, name: 8 }]) {
      const s = migrate({ ...newSave(5), coins: 77, club });
      expect(s.club).toBeNull();
      expect(s.coins).toBe(77);
    }
  });
});
