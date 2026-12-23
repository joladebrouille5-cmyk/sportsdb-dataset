/**
 * Every sentence of a match, in one place: the engine says what happened, with all a commentator needs, and gets the
 * words. One plain sentence per event for now.
 */
import type { Card } from "../../../data/types";
import type { GoalKind, Mode, TacticId, TeamSheet } from "./types";

type Score = [number, number];
/** What every line comes with: the minute, the team it concerns, the other one, and the score (home, away) after it. */
export interface Moment { min: number; team: TeamSheet; rival: TeamSheet; score: Score }
export type Line =
  | {
    type: "goal"; scorer: Card; assist: Card | null; kind: GoalKind;
    /** Scorer and passer play for the same club. */
    sameClub: boolean;
    /** The two defenders nearest to the scorer have nothing in common. */
    openDefence: boolean;
  }
  | { type: "chance"; player: Card; outcome: "arret" | "poteau" | "a_cote" | "contre"; keeper: Card | null; openDefence: boolean }
  | { type: "card"; player: Card; color: "jaune" | "rouge"; second: boolean }
  | { type: "injury"; player: Card }
  | { type: "sub"; out: Card; in: Card }
  | { type: "plan"; mode: Mode; tactic: TacticId }
  | { type: "whistle"; kind: "start" | "half" | "end" };

const GOAL: Record<GoalKind, (l: Extract<Line, { type: "goal" }>) => string> = {
  jeu: (l) => `${l.scorer.short} marque${l.assist ? `, servi par ${l.assist.short}` : ""}.`,
  tete: (l) => `${l.scorer.short} marque de la tête${l.assist ? `, centre signé ${l.assist.short}` : ""}.`,
  loin: (l) => `${l.scorer.short} marque de loin.`,
  contre: (l) => `${l.scorer.short} conclut le contre${l.assist ? ` lancé par ${l.assist.short}` : ""}.`,
  penalty: (l) => `${l.scorer.short} transforme le penalty.`,
  csc: (l) => `${l.scorer.short} marque contre son camp.`,
};

const CHANCE = {
  arret: (name: string) => `${name} frappe, le gardien arrête.`,
  poteau: (name: string) => `${name} touche le poteau.`,
  a_cote: (name: string) => `${name} frappe à côté.`,
  contre: (name: string) => `${name} voit sa frappe contrée.`,
};

const PLAN: Record<Mode, string> = { normal: "change de plan", attaque: "passe à l'attaque", ferme: "ferme le jeu" };

export function say(l: Line, moment: Moment): string {
  switch (l.type) {
    case "goal":
      return GOAL[l.kind](l);
    case "chance":
      return CHANCE[l.outcome](l.player.short);
    case "card":
      if (l.color === "jaune") return `Carton jaune pour ${l.player.short}.`;
      return l.second ? `Second jaune, ${l.player.short} est exclu.` : `Carton rouge pour ${l.player.short}.`;
    case "injury":
      return `${l.player.short} se blesse et ne peut pas continuer.`;
    case "sub":
      return `${l.in.short} remplace ${l.out.short}.`;
    case "plan":
      return l.tactic === "contre" && l.mode === "normal" ? `${moment.team.name} joue le contre.` : `${moment.team.name} ${PLAN[l.mode]}.`;
    case "whistle":
      if (l.kind === "start") return "Coup d'envoi.";
      return `${l.kind === "half" ? "Mi-temps" : "Fin du match"}, ${moment.score[0]}-${moment.score[1]}.`;
  }
}
