import { describe, expect, it } from "vitest";
import { SAVE_VERSION, SaveError, exportSave, importSave, migrate, newSave } from "./save";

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
});
