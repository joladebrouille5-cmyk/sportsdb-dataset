/**
 * What the season screens say and draw from a season: the lines of the table, the verdict at its end, the table as it
 * stood some rounds ago. Pure functions.
 */
import { standings, type SeasonState, type StandingRow } from "../../modes/season";

/** A line of the table, drawn under the rank `after`: above it you go up or take the title, below it you go down. */
export interface Zone { after: number; kind: "up" | "title" | "down" }

export const ZONE_WORDS: Record<Zone["kind"], string> = { up: "Montée", title: "Titre", down: "Relégation" };

export function zonesOf(division: number): Zone[] {
  const top: Zone = division === 1 ? { after: 1, kind: "title" } : { after: 2, kind: "up" };
  return division === 10 ? [top] : [top, { after: 4, kind: "down" }];
}

export type Verdict = "title" | "up" | "stay" | "down";

export function verdictOf(division: number, { rank, move }: { rank: number; move: -1 | 0 | 1 }): Verdict {
  if (division === 1 && rank === 1) return "title";
  return move === 1 ? "up" : move === -1 ? "down" : "stay";
}

/** The one line under the verdict, which looks ahead. `division` is the one the season was played in. */
export function closingLine(verdict: Verdict, division: number): string {
  if (verdict === "title") return "Le titre est à défendre.";
  if (verdict === "up") return `La Division ${division - 1} t’attend.`;
  if (verdict === "down") return `Une saison pour revenir en Division ${division}.`;
  return division === 1 ? "Le titre se jouera la saison prochaine." : "La montée se jouera la saison prochaine.";
}

export const ordinal = (rank: number): string => (rank === 1 ? "1er" : `${rank}e`);

/** The table with the first `rounds` rounds only. */
export const standingsAfter = (season: SeasonState, rounds: number): StandingRow[] =>
  standings({ ...season, fixtures: season.fixtures.map((f) => (f.round > rounds ? { ...f, score: null } : f)) });
