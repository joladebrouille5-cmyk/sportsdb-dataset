/**
 * Everything a finished match changes, in one update: the only place a match writes into the save.
 */
import type { Save } from "../core/save";
import type { Catalog } from "../data/types";
import { matchReward } from "../economy/wallet";
import type { Side } from "../match/engine";
import { simulateQuick } from "../match/sports/foot/sim";
import type { FootResult, TacticId } from "../match/sports/foot/types";
import { matchSeed, ROUNDS, teamSheet, type Fixture, type SeasonState } from "./season";

/** The player's match of `round`. `tactic` and `chemistry` are what the player played it with, for the objectives. */
export interface PlayedMatch { round: number; result: FootResult; side: Side; tactic: TacticId; chemistry: number }

/** The score of a match between two clubs of the computer: only the score is kept. */
function playRivals(season: SeasonState, f: Fixture, cat: Catalog): [number, number] {
  const sheet = (id: string) => {
    const club = season.clubs.find((c) => c.id === id)!;
    return teamSheet(club, club.squad, cat);
  };
  // Both have a habit of play: the tactics given are not used.
  return simulateQuick({
    seed: matchSeed(season, f), home: sheet(f.home), away: sheet(f.away), userSide: null, tactics: ["equilibre", "equilibre"],
  }).score;
}

/**
 * Writes the score, plays the two other matches of the round, pays, counts and moves to the next round. A match that is
 * not the one of the round under way (one already counted, above all) changes nothing.
 */
export function finishMatch(save: Save, m: PlayedMatch, cat: Catalog, now: number): { save: Save; coins: number } {
  const { season } = save;
  const played = season && !season.done && m.round === season.round
    ? season.fixtures.find((f) => f.round === m.round && f[m.side] === "user")
    : undefined;
  if (!season || !played) return { save, coins: 0 };

  const fixtures = season.fixtures.map((f) => {
    if (f.round !== m.round) return f;
    return { ...f, score: f === played ? m.result.score : playRivals(season, f, cat) };
  });
  const [us, them] = m.side === "home" ? m.result.score : [m.result.score[1], m.result.score[0]];
  const coins = matchReward(season.division, us > them ? "V" : us < them ? "D" : "N");
  const done = season.round >= ROUNDS;
  return {
    coins,
    save: {
      ...save,
      coins: save.coins + coins,
      stats: {
        matches: save.stats.matches + 1,
        wins: save.stats.wins + (us > them ? 1 : 0),
        goals: save.stats.goals + us,
      },
      season: { ...season, fixtures, round: done ? season.round : season.round + 1, done },
    },
  };
}
