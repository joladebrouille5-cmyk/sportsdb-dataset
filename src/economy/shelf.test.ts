import { describe, expect, it } from "vitest";
import { newSave, type Save } from "../core/save";
import { classiquesToElite, freePackReady, PACKS, type PackId, type PendingPack } from "./packs";
import { backInView, firstInView, packContents, packRates, packWarranty, shelfOf, freePackWait } from "./shelf";

const noon = (d: number, h = 12, m = 0) => new Date(2026, 11, d, h, m);
const waiting = (id: string, pack: PackId): PendingPack => ({ id, pack, cards: ["a"], best: "a", at: 0 });
const save = (fields: Partial<Save> = {}): Save => ({ ...newSave(0), ...fields });
const taken = (day: string | null) => ({ pity: 0, freePackDay: day, opened: 1 });
const keys = (s: Save, now = noon(23)) => shelfOf(s, now).map((i) => i.key);

describe("freePackReady", () => {
  it("un pack gratuit par jour, dès minuit", () => {
    expect(freePackReady(null, noon(23))).toBe(true);
    expect(freePackReady("2026-12-23", noon(23))).toBe(false);
    expect(freePackReady("2026-12-23", noon(23, 23, 59))).toBe(false);
    expect(freePackReady("2026-12-23", noon(24, 0, 0))).toBe(true);
  });
  it("une horloge reculée ou illisible ne donne rien", () => {
    expect(freePackReady("2026-12-23", noon(20))).toBe(false);
    expect(freePackReady(null, new Date(Number.NaN))).toBe(false);
  });
});

describe("classiquesToElite", () => {
  it("compte les Classiques jusqu'à l'Élite assuré, celui qui le contient compris", () => {
    expect(classiquesToElite(0)).toBe(15);
    expect(classiquesToElite(13)).toBe(2);
    expect(classiquesToElite(14)).toBe(1);
    expect(classiquesToElite(40)).toBe(1);
  });
});

describe("shelfOf", () => {
  it("les packs à ouvrir d'abord, puis le gratuit, puis les trois en vente", () => {
    const s = save({ pending: [waiting("classique-1", "classique"), waiting("bienvenue-2", "bienvenue")] });
    expect(keys(s)).toEqual(["classique-1", "bienvenue-2", "gratuit", "classique", "sport", "elite"]);
    expect(keys(save())).toEqual(["gratuit", "classique", "sport", "elite"]);
  });
  it("ne vend jamais le pack de bienvenue", () => {
    expect(shelfOf(save(), noon(23)).some((i) => i.def.id === "bienvenue")).toBe(false);
  });
  it("dit ce qu'il manque de pièces, 0 quand il y en a assez", () => {
    const missing = shelfOf(save({ coins: 1000 }), noon(23)).flatMap((i) => (i.kind === "sale" ? [i.missing] : []));
    expect(missing).toEqual([0, 1500, 6500]);
  });
  it("le gratuit reste en rayon une fois pris, et revient à minuit", () => {
    const s = save({ economy: taken("2026-12-23") });
    const free = (now: Date) => shelfOf(s, now).find((i) => i.kind === "free");
    expect(free(noon(23))).toMatchObject({ ready: false });
    expect(free(noon(24, 0, 0))).toMatchObject({ ready: true });
  });
});

describe("firstInView", () => {
  const at = (s: Save, kept: string | null = null) => {
    const items = shelfOf(s, noon(23));
    return items[firstInView(items, kept)]!.key;
  };
  const pending = [waiting("sport-3", "sport"), waiting("elite-4", "elite")];
  it("le gratuit du jour quand il est là, même avec des packs à ouvrir", () => {
    expect(at(save())).toBe("gratuit");
    expect(at(save({ pending }))).toBe("gratuit");
  });
  it("sinon le premier pack à ouvrir, sinon le premier en vente", () => {
    expect(at(save({ pending, economy: taken("2026-12-23") }))).toBe("sport-3");
    expect(at(save({ economy: taken("2026-12-23") }))).toBe("classique");
  });
  it("au retour d'une ouverture, le pack d'où l'on vient s'il est encore en rayon", () => {
    expect(at(save({ pending }), "elite")).toBe("elite");
    expect(at(save({ pending }), "elite-4")).toBe("elite-4");
    expect(at(save({ pending }), "classique-1")).toBe("gratuit");
  });
});

describe("backInView", () => {
  const today = taken("2026-12-23");
  const at = (s: Save, from: Parameters<typeof backInView>[1]) => {
    const items = shelfOf(s, noon(23));
    return items[backInView(items, from)]!.key;
  };
  it("un pack laissé sans l'ouvrir est encore là", () => {
    const s = save({ pending: [waiting("sport-3", "sport"), waiting("elite-4", "elite")], economy: today });
    expect(at(s, { key: "elite", pendingId: "elite-4" })).toBe("elite-4");
    expect(at(s, { key: "elite-4", pendingId: "elite-4" })).toBe("elite-4");
  });
  it("un pack qui attendait a été ouvert : au tour du suivant, pas de celui qui est en vente", () => {
    const s = save({ pending: [waiting("elite-5", "elite")], economy: today });
    expect(at(s, { key: "elite-4", pendingId: "elite-4" })).toBe("elite-5");
  });
  it("le dernier qui attendait a été ouvert : le premier en vente", () => {
    expect(at(save({ economy: today }), { key: "elite-4", pendingId: "elite-4" })).toBe("classique");
  });
  it("un pack acheté et ouvert : le même en rayon, pour recommencer, même si d'autres attendent", () => {
    const s = save({ pending: [waiting("elite-4", "elite")], economy: today });
    expect(at(s, { key: "sport", pendingId: "sport-6" })).toBe("sport");
  });
  it("le pack du jour ouvert : ce qui attend, sinon le premier en vente, pas le compte à rebours", () => {
    expect(at(save({ economy: today }), { key: "gratuit", pendingId: "gratuit-1" })).toBe("classique");
    expect(at(save({ pending: [waiting("elite-4", "elite")], economy: today }), { key: "gratuit", pendingId: "gratuit-1" })).toBe("elite-4");
  });
});

describe("ce que dit le rayon", () => {
  it("le contenu en une ligne", () => {
    expect(packContents(PACKS.gratuit)).toBe("3 cartes");
    expect(packContents(PACKS.classique)).toBe("5 cartes, au moins 1 Or");
    expect(packContents(PACKS.sport)).toBe("6 cartes, au moins 2 Or");
    expect(packContents(PACKS.elite)).toBe("5 cartes, au moins 1 Élite");
    expect(packContents(PACKS.bienvenue)).toBe("16 cartes, au moins 1 Or");
  });
  it("les taux par carte, le plus rare d'abord, écrits à la française", () => {
    expect(packRates(PACKS.gratuit)).toEqual([
      { rarity: 3, chance: "0,5 %" }, { rarity: 2, chance: "4,5 %" }, { rarity: 1, chance: "25 %" }, { rarity: 0, chance: "70 %" },
    ]);
    expect(packRates(PACKS.elite).map((r) => r.chance)).toEqual(["8 %", "32 %", "40 %", "20 %"]);
  });
  it("les taux du pack de bienvenue ne sont pas ceux de son tirage : il n'en montre pas", () => {
    expect(packRates(PACKS.bienvenue)).toEqual([]);
  });
  it("la garantie en toutes lettres, et le compte du Classique", () => {
    expect(packWarranty(PACKS.gratuit, 3)).toEqual([]);
    expect(packWarranty(PACKS.sport, 3)).toEqual(["Au moins 2 Or par pack."]);
    expect(packWarranty(PACKS.elite, 3)).toEqual(["Au moins 1 Élite par pack."]);
    expect(packWarranty(PACKS.classique, 0)).toEqual([
      "Au moins 1 Or par pack.", "Un Élite au plus tard au 15e pack : encore 15 au maximum.",
    ]);
    expect(packWarranty(PACKS.classique, 14)[1]).toBe("Un Élite au plus tard au 15e pack : c’est le prochain.");
  });
});

describe("l'attente du pack du jour", () => {
  const now = new Date(2027, 0, 6, 22, 0);
  it("compte jusqu'à minuit le jour même, et donne la date quand l'horloge a reculé", () => {
    expect(freePackWait("2027-01-06", now)).toEqual({ ms: 2 * 3_600_000 });
    expect(freePackWait("2027-01-09", now)).toEqual({ date: "10 janvier" });
    expect(freePackWait("2027-01-31", now)).toEqual({ date: "1er février" });
  });
});
