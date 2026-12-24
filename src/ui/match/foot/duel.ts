/** The two teams before the match, line against line: what each is worth at its own job, and its best player there. */
import { FORMATIONS } from "../../../club/formations";
import type { Card } from "../../../data/types";
import { lineForms, ROLE, type LineForms } from "../../../match/sports/foot/forces";
import type { TacticId, TeamSheet } from "../../../match/sports/foot/types";
import type { Matchday } from "../matchday";

export interface DuelLine {
  label: string;
  /** Home, then away. */
  cards: [Card, Card];
  values: [number, number];
}
const LINES: { role: keyof LineForms; label: string }[] = [
  { role: "att", label: "Attaque" }, { role: "mid", label: "Milieu" }, { role: "def", label: "Défense" },
];

export function duelOf({ setup }: Matchday): DuelLine[] {
  const teams = [setup.home, setup.away].map((sheet, i) => ({
    sheet,
    // At kick-off: everybody fresh, no plan yet.
    forms: lineForms({
      side: i ? "away" : "home", sheet, bench: sheet.bench, changes: 0, mode: "normal", tactic: "equilibre",
      slots: sheet.xi.map((card) => ({ card, stamina: 100, booked: false })),
    }),
  }));
  const best = (sheet: TeamSheet, role: keyof LineForms) =>
    sheet.xi.filter((_, slot) => ROLE[FORMATIONS[sheet.squad.formation][slot]!.pos] === role).reduce((a, b) => (b.note > a.note ? b : a));
  const both = <T>(of: (team: (typeof teams)[number]) => T) => teams.map(of) as [T, T];
  return LINES.map(({ role, label }) => ({
    label, cards: both((t) => best(t.sheet, role)), values: both((t) => Math.round(t.forms[role])),
  }));
}

/** What is known of the other side's plan: its habit, not what it will do. */
export const HABIT: Record<TacticId, string> = {
  pressing: "Joue souvent en pressing haut",
  equilibre: "Joue souvent l’équilibre",
  contre: "Joue souvent en contre-attaque",
};
