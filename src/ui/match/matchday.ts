/**
 * The match of the day, from the tunnel to the ratings: prepared from the season, shared by the three screens. Football's
 * own; another sport prepares its day with its own setup.
 */
import { create } from "zustand";
import { ensurePlayable, isComplete } from "../../club/squad";
import type { Save } from "../../core/save";
import type { Card, Catalog } from "../../data/types";
import type { Side } from "../../match/engine";
import type { FootResult, MatchSetup, TacticId, TeamSheet } from "../../match/sports/foot/types";
import type { Objective } from "../../modes/objectives";
import { matchSeed, rivalSheet, standings, teamSheet, userFixture, type StandingRow } from "../../modes/season";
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
  /** The objectives the match moved, and where each stood before it. */
  objectives: { objective: Objective; from: number }[];
}

/**
 * The player's next match, or the tab to go to instead: the season when it is over or not drawn, the team when there are
 * not eleven players.
 */
export function prepareMatchday(save: Save, cat: Catalog): Matchday | "season" | "squad" {
  const { season, club } = save;
  const fixture = season && userFixture(season);
  if (!season || !fixture || !club) return "season";
  const owned = Object.keys(save.owned).flatMap((id) => cat.byId.get(id) ?? []);
  const squad = ensurePlayable(save.squads.foot, owned, cat);
  if (!isComplete(squad)) return "squad";
  const sheet = (id: string): TeamSheet => (id === "user" ? teamSheet(club, squad, cat) : rivalSheet(season, id, cat));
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

interface MatchdayState { day: Matchday | null; outcome: Outcome | null; tactic: TacticId }
/**
 * `day` is set by the pre-match, `outcome` by the final whistle; both are gone once the result has been read. `tactic` is
 * the player's last choice, offered again before the next match.
 */
export const useMatchday = create<MatchdayState>(() => ({ day: null, outcome: null, tactic: "equilibre" }));
