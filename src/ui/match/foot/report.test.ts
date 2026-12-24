import { describe, expect, it } from "vitest";
import type { Card } from "../../../data/types";
import type { FootEvent, FootResult, TeamSheet } from "../../../match/sports/foot/types";
import { courseOf, reportOf } from "./report";

const card = (id: string, pos = "MC") => ({ id, short: id, pos }) as Card;
const team = (k: string) =>
  ({ xi: Array.from({ length: 11 }, (_, i) => card(`${k}${i}`, i ? "MC" : "G")), bench: [card(`${k}11`), card(`${k}12`)] }) as TeamSheet;
const day = { setup: { home: team("h"), away: team("a") }, side: "home" as const };
const notes = (k: string, n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${k}${i}`, 6 + i / 10]));
const result = (over: Partial<FootResult> = {}): FootResult => ({
  score: [2, 1], ratings: [notes("h", 12), notes("a", 11)], motm: { side: "home", id: "h9" },
  stats: { possession: [50, 50], shots: [1, 1], onTarget: [1, 1] },
  events: [
    { t: "goal", min: 12, side: "home", scorer: "h9", assist: "h7", kind: "jeu", text: "" },
    { t: "goal", min: 30, side: "home", scorer: "a4", assist: null, kind: "csc", text: "" },
    { t: "goal", min: 50, side: "away", scorer: "a10", assist: "a9", kind: "tete", text: "" },
    { t: "sub", min: 60, side: "home", in: "h11", out: "h3", text: "" },
    { t: "card", min: 70, side: "away", player: "a4", color: "jaune", text: "" },
    { t: "chance", min: 80, side: "away", player: "a9", outcome: "arret", text: "" },
    { t: "chance", min: 81, side: "away", player: "a9", outcome: "poteau", text: "" },
  ] as FootEvent[],
  ...over,
});

describe("le bilan du match", () => {
  it("dit l'issue du côté du joueur", () => {
    expect(reportOf(day, result()).word).toBe("Victoire");
    expect(reportOf({ ...day, side: "away" }, result()).word).toBe("Défaite");
    expect(reportOf(day, result({ score: [1, 1] })).word).toBe("Match nul");
  });

  it("donne une ligne à chaque joueur entré en jeu, les remplaçants à la fin", () => {
    const [home, away] = reportOf(day, result()).teams;
    expect(home.map((l) => l.card.id)).toEqual([...Array(12).keys()].map((i) => `h${i}`));
    expect(home.map((l) => l.sub).lastIndexOf(false)).toBe(10);
    expect(away).toHaveLength(11);
  });

  it("compte les buts de chacun, et pas ceux contre son camp", () => {
    const [home, away] = reportOf(day, result()).teams;
    expect(home[9]).toMatchObject({ goals: 1, own: 0, rating: 6.9 });
    expect(away[4]).toMatchObject({ goals: 0, own: 1, shown: "jaune" });
  });

  it("dit en quelques mots ce qu'a fait l'homme du match", () => {
    expect(reportOf(day, result()).star).toMatchObject({ card: { id: "h9" }, side: 0, rating: 6.9, did: "1 but" });
    const both = result({ motm: { side: "away", id: "a9" }, events: [...result().events, ...[60, 61].map((min) => ({ ...result().events[2]!, min, scorer: "a9", assist: null }) as FootEvent)] });
    expect(reportOf(day, both).star.did).toBe("2 buts, 1 passe décisive");
    expect(reportOf(day, result({ motm: { side: "home", id: "h0" } })).star.did).toBe("1 arrêt");
    expect(reportOf(day, result({ motm: { side: "home", id: "h2" } })).star.did).toBe(null);
    const spot = { t: "chance", min: 85, side: "away", player: "a9", outcome: "arret", penalty: true, text: "" } as FootEvent;
    expect(reportOf(day, result({ motm: { side: "home", id: "h0" }, events: [...result().events, spot] })).star.did).toBe("1 penalty arrêté, 1 arrêt");
  });
});

describe("le match entier, sur une ligne", () => {
  it("garde la domination de chaque quart d'heure, les buts et les exclusions", () => {
    const phase = (min: number, momentum: number) => ({ t: "phase", min, momentum }) as FootEvent;
    const red = { t: "card", min: 88, side: "home", player: "h2", color: "rouge", text: "" } as FootEvent;
    const { quarters, marks } = courseOf([phase(15, 0.4), ...result().events, phase(30, -0.2), red]);
    expect(quarters).toEqual([0.4, -0.2]);
    expect(marks.map(({ side, min, kind }) => [side, min, kind])).toEqual([[0, 12, "but"], [0, 30, "but"], [1, 50, "but"], [0, 88, "rouge"]]);
    expect(new Set(marks.map((m) => m.key)).size).toBe(4);
  });
});
