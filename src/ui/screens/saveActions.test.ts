import { describe, expect, it } from "vitest";
import type { ClubProfile } from "../../club/crest";
import { exportSave, newSave, SAVE_VERSION, type Save } from "../../core/save";
import { checkImport, freshStart, imported, sameName } from "./saveActions";

const club: ClubProfile = {
  name: "Étoile d’Albi", short: "ALB", founded: 1,
  crest: { shape: "ecu", pattern: "uni", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "EA", stars: 0 },
};
const save: Save = { ...newSave(5), club, coins: 3200, division: 7, owned: { a: { at: 1, seen: true }, b: { at: 1, seen: true } } };

describe("vérifier un texte à importer", () => {
  it("dit ce qu'il contient, même collé avec des retours à la ligne", () => {
    const text = exportSave(save).replace(/(.{40})/g, "$1\n");
    expect(checkImport(`  ${text}\n`)).toEqual({ ok: true, save, club, cards: 2, coins: 3200, division: 7 });
  });
  it("refuse un texte coupé, modifié, vide ou étranger, avec une phrase pour le joueur", () => {
    const text = exportSave(save);
    for (const bad of ["", "   ", "bonjour", text.slice(0, -40), text.slice(20)]) {
      expect(checkImport(bad)).toEqual({ ok: false, reason: "Ce texte n’est pas une sauvegarde entière. Copie-le en entier, puis réessaie." });
    }
  });
  it("refuse une sauvegarde d'une version plus récente, et le dit", () => {
    const later = checkImport(exportSave({ ...save, v: SAVE_VERSION + 1 }));
    expect(later).toEqual({ ok: false, reason: "Cette sauvegarde vient d’une version plus récente. Mets d’abord le jeu à jour." });
  });
  it("refuse une sauvegarde sans club : elle ne remplacerait le tien par rien", () => {
    expect(checkImport(exportSave(newSave(5)))).toEqual({ ok: false, reason: "Cette sauvegarde n’a pas encore de club." });
  });
});

describe("remplacer par une sauvegarde importée", () => {
  it("garde de ce téléphone ce qui y a déjà été montré", () => {
    const here = { ...newSave(1), seen: ["sauvegarde-abimee", "repere:tactique"] };
    const next = imported(here, { ...save, seen: ["repere:tactique", "repere:decision"] });
    expect(next).toEqual({ ...save, seen: ["sauvegarde-abimee", "repere:tactique", "repere:decision"] });
  });
});

describe("recommencer", () => {
  it("garde les réglages et ce qui a déjà été montré, rien du club", () => {
    const settings = { sfx: 0.1, ambience: 0, haptics: false, reduceMotion: true, speed: 2 as const };
    const fresh = freshStart({ ...save, settings, seen: ["repere:tactique"] }, 99);
    expect(fresh).toEqual({ ...newSave(99), settings, seen: ["repere:tactique"] });
  });
  it("le nom du club est reconnu sans ses accents, ses majuscules ni sa bonne apostrophe", () => {
    expect(sameName("  etoile d'albi ", "Étoile d’Albi")).toBe(true);
    expect(sameName("Étoile d’Albi", "Étoile d’Albi")).toBe(true);
    expect(sameName("Étoile", "Étoile d’Albi")).toBe(false);
    expect(sameName("", "Étoile d’Albi")).toBe(false);
  });
});
