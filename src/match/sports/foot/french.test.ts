import { describe, expect, it } from "vitest";
import { clubForms, de, que } from "./french";

describe("les noms dans la phrase", () => {
  it("« d’ » devant une voyelle, jamais devant un H qui s'entend ni devant Y", () => {
    const said: Record<string, string> = {
      Odobert: "d’Odobert", Hakimi: "de Hakimi", Yamal: "de Yamal", Kane: "de Kane", Édouard: "d’Édouard",
      Özer: "d’Özer", Ødegaard: "d’Ødegaard", İlkhan: "d’İlkhan", "El Shaarawy": "d’El Shaarawy", Haaland: "de Haaland",
      Hernandez: "d’Hernandez", Honorat: "d’Honorat", Yıldız: "de Yıldız", "N'Diaye": "de N'Diaye",
    };
    for (const [name, words] of Object.entries(said)) expect(de(name)).toBe(words);
    expect([que("Odobert"), que("Hakimi"), que("Yamal")]).toEqual(["qu’Odobert", "que Hakimi", "que Yamal"]);
  });

  it("l'article d'un club vient de son premier mot", () => {
    const forms = (name: string) => {
      const f = clubForms(name);
      return [f.name, f.de, f.a];
    };
    expect(forms("FC Albi")).toEqual(["le FC Albi", "du FC Albi", "au FC Albi"]);
    expect(forms("Racing Colmar")).toEqual(["le Racing Colmar", "du Racing Colmar", "au Racing Colmar"]);
    expect(forms("US Saint-Malo")).toEqual(["l’US Saint-Malo", "de l’US Saint-Malo", "à l’US Saint-Malo"]);
    expect(forms("Olympique Alès")).toEqual(["l’Olympique Alès", "de l’Olympique Alès", "à l’Olympique Alès"]);
    expect(forms("Kendal Town")).toEqual(["Kendal Town", "de Kendal Town", "à Kendal Town"]);
    expect(forms("Omnisport")).toEqual(["Omnisport", "d’Omnisport", "à Omnisport"]);
    expect(forms("Le Puy Foot")).toEqual(["Le Puy Foot", "du Puy Foot", "au Puy Foot"]);
  });

  it("un nom au pluriel : « l'équipe des Aigles gagne », jamais « Les Aigles gagne »", () => {
    expect(clubForms("Les Aigles")).toEqual({
      name: "l’équipe des Aigles", de: "des Aigles", a: "à l’équipe des Aigles",
    });
  });
});
