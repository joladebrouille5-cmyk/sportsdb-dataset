import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { autoBuild, emptySquad } from "../../club/squad";
import { newSave, type Save } from "../../core/save";
import { indexCatalog } from "../../data/catalog";
import { finishMatch } from "../../modes/finish";
import { startNextSeason } from "../../modes/season";
import { FootMatch } from "../../match/sports/foot/sim";
import { duelOf } from "./foot/duel";
import { prepareMatchday, tacticOf, withTactic, type Matchday } from "./matchday";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")));
const NOW = Date.UTC(2026, 11, 24);
const crest = { shape: "ecu", pattern: "rayures", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RC", stars: 0 } as const;
const cards = cat.cards.slice(0, 400);
const club = (over: Partial<Save> = {}): Save => ({
  ...newSave(NOW),
  club: { name: "Racing Colmar", short: "COL", crest, founded: NOW } as Save["club"],
  owned: Object.fromEntries(cards.map((c) => [c.id, { at: NOW, seen: true }])),
  squads: { foot: autoBuild(cards, "4-3-3", cat) },
  ...over,
});
const day = (save: Save): Matchday => {
  const d = prepareMatchday(save, cat);
  if (typeof d === "string") throw new Error(d);
  return d;
};

describe("le jour de match", () => {
  it("prépare la prochaine rencontre du club, la même après avoir relancé l'application", () => {
    const save = startNextSeason(club(), cat, NOW);
    const today = day(save);
    expect([today.round, today.division]).toEqual([1, 10]);
    expect(today.setup[today.side].name).toBe("Racing Colmar");
    expect(day(save)).toEqual(today);
  });

  it("renvoie à la saison quand il n'y a rien à jouer, à l'équipe quand il manque des joueurs", () => {
    expect(prepareMatchday(club(), cat)).toBe("season");
    const short = cards.slice(0, 7);
    const save = club({ owned: Object.fromEntries(short.map((c) => [c.id, { at: NOW, seen: true }])), squads: { foot: emptySquad() } });
    expect(prepareMatchday(startNextSeason(save, cat, NOW), cat)).toBe("squad");
  });

  it("la tactique du joueur est la sienne, à domicile comme à l'extérieur", () => {
    let save = startNextSeason(club(), cat, NOW);
    const sides = new Set<string>();
    for (let i = 0; i < 6; i++) {
      const today = withTactic(day(save), "contre");
      sides.add(today.side);
      expect(tacticOf(today)).toBe("contre");
      const match = new FootMatch(today.setup);
      while (!match.done) {
        const last = match.next().at(-1)!;
        if (last.t === "decision") match.decide(last.options.find((o) => o.neutral)!.id);
      }
      const { round, side } = today;
      save = finishMatch(save, { round, side, result: match.result(), tactic: "contre", chemistry: 0 }, cat, NOW).save;
    }
    expect(sides).toEqual(new Set(["home", "away"]));
  });

  it("oppose les deux équipes ligne à ligne, avec le meilleur de chacune", () => {
    const today = day(startNextSeason(club(), cat, NOW));
    const lines = duelOf(today);
    expect(lines.map((l) => l.label)).toEqual(["Attaque", "Milieu", "Défense"]);
    for (const { cards: pair, values } of lines) {
      expect(today.setup.home.xi).toContain(pair[0]);
      expect(today.setup.away.xi).toContain(pair[1]);
      for (const v of values) expect(v).toBeGreaterThan(20);
      for (const v of values) expect(Number.isInteger(v)).toBe(true);
    }
    // Three different players a side.
    for (const i of [0, 1] as const) expect(new Set(lines.map((l) => l.cards[i].id)).size).toBe(3);
  });
});
