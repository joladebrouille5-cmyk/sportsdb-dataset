import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { squadChemistry } from "../club/chemistry";
import { newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { matchReward } from "../economy/wallet";
import type { Side } from "../match/engine";
import { simulateQuick } from "../match/sports/foot/sim";
import { finishMatch, type PlayedMatch } from "./finish";
import { settleObjectives } from "./objectives";
import { matchSeed, standings, startNextSeason, teamSheet, userFixture } from "./season";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const crest = { shape: "rond", pattern: "uni", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RA", stars: 0 } as const;
const founded: Save = { ...newSave(5), club: { name: "Racing Albi", short: "ALB", crest, founded: 5 } };
const start = startNextSeason(founded, cat, 9);

/** The player's match of the round under way, played at once with the first rival's players. */
function play(save: Save, score?: [number, number]): PlayedMatch {
  const season = save.season!;
  const f = userFixture(season)!;
  const side: Side = f.home === "user" ? "home" : "away";
  const rival = season.clubs.find((c) => c.id === (side === "home" ? f.away : f.home))!;
  const mine = teamSheet(save.club!, season.clubs[0]!.squad, cat);
  const theirs = teamSheet(rival, rival.squad, cat);
  const result = simulateQuick({
    seed: matchSeed(season, f), home: side === "home" ? mine : theirs, away: side === "home" ? theirs : mine,
    userSide: side, tactics: ["equilibre", "equilibre"],
  });
  return {
    round: season.round, result: score ? { ...result, score } : result, side, tactic: "equilibre",
    chemistry: squadChemistry(season.clubs[0]!.squad, cat).total,
  };
}

describe("un match terminé", () => {
  it("écrit les trois scores de la journée, paie, compte et passe à la suivante", () => {
    const m = play(start);
    const mine = m.side === "home" ? 0 : 1;
    const [us, them] = [m.result.score[mine]!, m.result.score[1 - mine]!];
    const { save, coins } = finishMatch(start, m, cat, 10);
    const round = save.season!.fixtures.filter((f) => f.round === 1);
    expect(round.every((f) => f.score !== null)).toBe(true);
    expect(round.find((f) => f.home === "user" || f.away === "user")!.score).toEqual(m.result.score);
    expect(save.season!.fixtures.filter((f) => f.round > 1).every((f) => f.score === null)).toBe(true);
    expect([save.season!.round, save.season!.done]).toEqual([2, false]);
    expect(coins).toBe(matchReward(10, us > them ? "V" : us < them ? "D" : "N"));
    expect(save.coins).toBe(start.coins + coins);
    expect(save.stats).toEqual({ matches: 1, wins: us > them ? 1 : 0, goals: us });
    expect(standings(save.season!).every((r) => r.p === 1)).toBe(true);
    expect(JSON.stringify(save.season)).not.toContain('"text"');
  });

  it("compte une victoire et ses buts, d'un côté comme de l'autre", () => {
    const side = userFixture(start.season!)!.home === "user" ? 0 : 1;
    const score: [number, number] = side === 0 ? [3, 1] : [1, 3];
    const { save, coins } = finishMatch(start, play(start, score), cat, 10);
    expect([coins, save.stats.wins, save.stats.goals]).toEqual([matchReward(10, "V"), 1, 3]);
  });

  it("appelé deux fois pour la même journée, ne compte qu'une fois", () => {
    const m = play(start);
    const once = finishMatch(start, m, cat, 10).save;
    const twice = finishMatch(once, m, cat, 11);
    expect(twice.save).toBe(once);
    expect(twice.coins).toBe(0);
  });

  it("ne compte rien hors saison, ni pour un match qui n'est pas celui de la journée", () => {
    const m = play(start);
    expect(finishMatch(founded, m, cat, 10)).toEqual({ save: founded, coins: 0 });
    const wrong = { ...m, side: m.side === "home" ? "away" : "home" } as PlayedMatch;
    expect(finishMatch(start, wrong, cat, 10).save).toBe(start);
    expect(finishMatch(start, { ...m, round: 2 }, cat, 10).save).toBe(start);
  });

  it("ne paie pas une seconde fois un match dont le score est écrit, même si la journée ou la fin sont abîmées", () => {
    const m = play(start);
    const once = finishMatch(start, m, cat, 10).save;
    // The round went back without the score: a damaged save.
    const back: Save = { ...once, season: { ...once.season!, round: 1 } };
    expect(finishMatch(back, m, cat, 11)).toEqual({ save: back, coins: 0 });
  });

  it("joue les autres matchs de la même façon à chaque fois", () => {
    const m = play(start);
    expect(finishMatch(start, m, cat, 10).save).toEqual(finishMatch(start, m, cat, 99).save);
  });

  it("au dixième, la saison est finie et ne prend plus rien", () => {
    let save = start;
    for (let round = 1; round <= 10; round++) save = finishMatch(save, play(save), cat, round).save;
    expect([save.season!.round, save.season!.done, save.stats.matches]).toEqual([10, true, 10]);
    expect(userFixture(save.season!)).toBeNull();
    expect(standings(save.season!).map((r) => r.p)).toEqual(Array(6).fill(10));
    const last: PlayedMatch = { ...play(start), round: 10 };
    expect(finishMatch(save, last, cat, 11).save).toBe(save);
  });
});

describe("les objectifs d'un match", () => {
  const club: Save = { ...start, owned: Object.fromEntries(start.season!.clubs[0]!.squad.xi.map((id) => [id!, { at: 1, seen: true }])) };

  it("avancent une fois, pas deux pour le même match", () => {
    const now = new Date(2027, 0, 6, 12).getTime();
    const open = settleObjectives(club, cat, new Date(now));
    const goals = { id: "g", kind: "marquer" as const, target: 99, param: null, progress: 0, reward: { coins: 1, pack: null }, label: "", claimed: false };
    const save: Save = { ...open, objectives: { ...open.objectives!, daily: [goals] } };
    const m = play(save, [2, 2]);
    const once = finishMatch(save, m, cat, now).save;
    expect(once.objectives!.daily[0]!.progress).toBe(2);
    expect(finishMatch(once, m, cat, now).save).toBe(once);
  });
});
