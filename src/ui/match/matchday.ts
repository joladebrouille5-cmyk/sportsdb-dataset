/**
 * The match of the day, from the tunnel to the ratings: prepared from the season, shared by the three screens. Football's
 * own; another sport prepares its day with its own setup.
 */
import { create } from "zustand";
import { ensurePlayable } from "../../club/squad";
import type { Save } from "../../core/save";
import type { Card, Catalog } from "../../data/types";
import type { Side } from "../../match/engine";
import type { FootResult, MatchSetup, TacticId, TeamSheet } from "../../match/sports/foot/types";
import { matchSeed, standings, teamSheet, userFixture, type StandingRow } from "../../modes/season";
import { matchColours, type SideColours } from "./colours";
import { groundOf, type Ground } from "./grounds";

export interface Matchday {
  setup: MatchSetup;
  /** The side of the player's club. */
  side: Side;
  round: number;
  division: number;
  ground: Ground;
  /** Home, then away. */
  colours: [SideColours, SideColours];
}
export interface Outcome {
  result: FootResult;
  coins: number;
  /** The table, before the round and after it. */
  before: StandingRow[];
  after: StandingRow[];
}

/** The player's next match; null when the season is over or not drawn. */
export function prepareMatchday(save: Save, cat: Catalog): Matchday | null {
  const { season, club } = save;
  const fixture = season && userFixture(season);
  if (!season || !fixture || !club) return null;
  const owned = Object.keys(save.owned).flatMap((id) => cat.byId.get(id) ?? []);
  const sheet = (id: string): TeamSheet => {
    if (id === "user") return teamSheet(club, ensurePlayable(save.squads.foot, owned, cat), cat);
    const rival = season.clubs.find((c) => c.id === id)!;
    return teamSheet(rival, rival.squad, cat);
  };
  const [home, away] = [sheet(fixture.home), sheet(fixture.away)];
  const side: Side = fixture.home === "user" ? "home" : "away";
  return {
    setup: { seed: matchSeed(season, fixture), home, away, userSide: side, tactics: ["equilibre", "equilibre"] },
    side,
    round: fixture.round,
    division: season.division,
    ground: groundOf(side === "home" ? save.createdAt : fixture.home),
    colours: matchColours(home.crest!, away.crest!),
  };
}

/** The same day, with the tactic chosen by the player. A rival keeps its own habit. */
export function withTactic(day: Matchday, tactic: TacticId): Matchday {
  const tactics: MatchSetup["tactics"] = day.side === "home" ? [tactic, "equilibre"] : ["equilibre", tactic];
  return { ...day, setup: { ...day.setup, tactics } };
}
export const tacticOf = ({ setup, side }: Matchday): TacticId => setup.tactics[side === "home" ? 0 : 1];
export const tableOf = (save: Save): StandingRow[] => (save.season ? standings(save.season) : []);

/** Every card that may appear in the match, by id. */
export function castOf({ setup }: Matchday): Map<string, Card> {
  return new Map([setup.home, setup.away].flatMap((t) => [...t.xi, ...t.bench]).map((c) => [c.id, c]));
}

interface MatchdayState { day: Matchday | null; outcome: Outcome | null }
/** `day` is set by the pre-match, `outcome` by the final whistle. */
export const useMatchday = create<MatchdayState>(() => ({ day: null, outcome: null }));
