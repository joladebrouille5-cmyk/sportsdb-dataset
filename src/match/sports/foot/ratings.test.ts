import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import type { Card, FootPos } from "../../../data/types";
import type { Placed } from "./forces";
import { bestPlayer, duel, emptyTally, eventRating, rate, Scorebook, type Rated } from "./ratings";

const rated = (more: Partial<Rated> = {}, tally: Partial<Rated["tally"]> = {}): Rated => ({
  tally: { ...emptyTally(), ...tally }, role: "mid", margin: 0, cleanSheet: false, duel: 0, minutes: 90, draw: 0.5, ...more,
});

describe("notes", () => {
  it("la formule des événements", () => {
    expect(rate(rated())).toBe(6);
    expect(rate(rated({ margin: 2 }, { goals: 2, assists: 1 }))).toBe(8.9);
    expect(rate(rated({ margin: -1 }, { yellow: 1, red: 1 }))).toBe(4);
    expect(rate(rated({ role: "def", cleanSheet: true }))).toBe(6.5);
    expect(rate(rated({ role: "g", cleanSheet: true }, { saves: 3 }))).toBe(7.4);
    expect(rate(rated({ margin: 5 }, { goals: 6 }))).toBe(10);
  });

  it("le match ajoute sa part, à 0,7 près au plus", () => {
    for (const role of ["g", "def", "mid", "att"] as const) {
      for (const d of [-1, 0, 1]) {
        for (const draw of [0, 0.999]) {
          for (const conceded of [0, 9]) {
            const who = rated({ role, duel: d, draw }, { goals: 1, conceded });
            expect(Math.abs(rate(who) - eventRating(who))).toBeLessThanOrEqual(0.7 + 1e-9);
          }
        }
      }
    }
    expect(rate(rated({ duel: 0.1 }))).toBeGreaterThan(6);
    expect(rate(rated({ role: "def" }, { conceded: 2 }))).toBeLessThan(6);
    expect(rate(rated({ role: "att" }, { conceded: 2 }))).toBe(6);
    expect(rate(rated({ draw: 0.95 }))).toBeGreaterThan(rate(rated({ draw: 0.05 })));
  });

  it("un remplaçant tout juste entré reste près de la formule", () => {
    const late = rated({ duel: 1, draw: 0.999, minutes: 4 });
    expect(rate(late)).toBeLessThanOrEqual(6.1);
  });

  it("chaque ligne face à celle d'en face", () => {
    const strong = { att: 80, mid: 80, def: 80 };
    const weak = { att: 70, mid: 70, def: 70 };
    for (const role of ["g", "def", "mid", "att"] as const) {
      expect(duel(role, strong, weak)).toBeGreaterThan(0);
      expect(duel(role, weak, strong)).toBeLessThan(0);
    }
    expect(duel("def", { att: 0, mid: 0, def: 80 }, { att: 80, mid: 0, def: 0 })).toBe(0);
  });

  it("homme du match : la meilleure note, le vainqueur à égalité", () => {
    expect(bestPlayer([{ a: 7 }, { b: 7.1 }], [1, 0])).toEqual({ side: "away", id: "b" });
    expect(bestPlayer([{ a: 7 }, { b: 7 }], [0, 1])).toEqual({ side: "away", id: "b" });
  });

  it("homme du match : jamais un joueur sorti avant l'heure de jeu", () => {
    const early = (id: string) => id === "a";
    expect(bestPlayer([{ a: 9, c: 7 }, { b: 7.5 }], [1, 0], [early, () => false])).toEqual({ side: "away", id: "b" });
    // The same card on both sides: only the one who left is set aside.
    expect(bestPlayer([{ a: 9 }, { a: 8 }], [1, 0], [early, () => false])).toEqual({ side: "away", id: "a" });
  });
});

describe("feuille de notes", () => {
  const card = (id: string, pos: FootPos): Card => ({
    id, pid: id, sport: "foot", name: id, short: id, pos, note: 70, rarity: 1, stats: [70, 70, 70], nation: "fr",
    club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
  });
  const cards = [card("g", "G"), card("dc", "DC"), card("bu", "BU"), card("banc", "MC")];
  const at = (c: Card, pos = c.pos, slot = 0): Placed => ({ slot, pos, player: { card: c, stamina: 100, booked: false } });
  const level = { att: 70, mid: 70, def: 70 };
  const match = { margin: 0, cleanSheet: false, rivalLines: level, end: 90 };
  const book = () => {
    const b = new Scorebook(cards.slice(0, 3).map((c) => at(c)));
    b.quarter(level);
    return b;
  };

  it("note ceux qui sont entrés, et eux seuls", () => {
    const b = book();
    expect(Object.keys(b.marks(cards, match, makeRng(1)))).toEqual(["g", "dc", "bu"]);
    b.enter("banc", "MC", 60);
    expect(Object.keys(b.marks(cards, match, makeRng(1)))).toEqual(["g", "dc", "bu", "banc"]);
  });

  it("chacun est noté à la place qu'il tient, pas à celle de sa carte", () => {
    // Nothing let in: worth half a point to a defender, nothing to a forward.
    const shut = { ...match, cleanSheet: true };
    const marks = (pos: FootPos) => {
      const b = new Scorebook([at(cards[2]!, pos)]);
      b.quarter(level);
      b.enter("banc", pos, 45);
      return b.marks(cards, shut, makeRng(1));
    };
    expect(marks("DC").bu! - marks("BU").bu!).toBeCloseTo(0.5);
    expect(marks("DC").banc! - marks("MC").banc!).toBeCloseTo(0.5);
  });

  it("un changement ne déplace le tirage de personne", () => {
    const before = book().marks(cards, match, makeRng(1));
    const changed = book();
    changed.enter("banc", "MC", 60);
    changed.leave("dc", 60);
    expect(changed.marks(cards, match, makeRng(1)).bu).toBe(before.bu);
  });

  it("ce qu'un joueur a fait et le temps passé sur le terrain comptent", () => {
    const b = book();
    b.tally("bu").goals++;
    b.enter("banc", "MC", 88);
    const marks = b.marks(cards, match, makeRng(1));
    expect(marks.bu).toBeGreaterThanOrEqual(6.3);
    expect(Math.abs(marks.banc! - 6)).toBeLessThanOrEqual(0.1);
  });

  it("sorti avant la 60e : blessé, remplacé ou exclu ; pas après, ni un remplaçant resté jusqu'au bout", () => {
    const b = book();
    expect(b.leftEarly("g")).toBe(false);
    b.leave("g", 29);
    b.leave("dc", 59);
    b.leave("bu", 60);
    b.enter("banc", "MC", 75);
    expect(["g", "dc", "bu", "banc"].map((id) => b.leftEarly(id))).toEqual([true, true, false, false]);
  });

  it("la première sortie compte", () => {
    const b = book();
    b.leave("dc", 2);
    b.leave("dc", 90);
    b.tally("dc").conceded = 3;
    expect(Math.abs(b.marks(cards, match, makeRng(1)).dc! - 6)).toBeLessThanOrEqual(0.1);
  });
});
