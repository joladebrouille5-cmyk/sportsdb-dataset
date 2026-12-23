/**
 * What the hub says about the club: its star, its rating, and what its main button does. Pure functions.
 */
import type { Card, Catalog } from "../data/types";
import { isComplete, squadNote, type SlotRef, type Squad } from "./squad";

const collator = new Intl.Collator("fr");

/** The best card of a team: among the starters, else on the bench; equal ratings by name. */
export function teamStar(s: Squad, cat: Catalog): Card | null {
  const best = (ids: (string | null)[]) =>
    ids
      .flatMap((id) => (id === null ? [] : (cat.byId.get(id) ?? [])))
      .sort((a, b) => b.note - a.note || collator.compare(a.name, b.name))[0];
  return best(s.xi) ?? best(s.bench) ?? null;
}

/**
 * The club's rating: that of its football team while it is the only section (spec 3). Null until a starter is
 * placed. The other sports join here, each with its own team.
 */
export function clubNote(squads: { foot: Squad }, cat: Catalog): number | null {
  return squads.foot.xi.some((id) => id !== null && cat.byId.has(id)) ? squadNote(squads.foot, cat) : null;
}

export type PlayAction = { label: "Jouer" } | { label: "Compléter l’équipe"; slot: SlotRef };

/** A match never starts with a hole: until the eleven is whole, the button leads to the first one. */
export function playAction(s: Squad): PlayAction {
  if (isComplete(s)) return { label: "Jouer" };
  return { label: "Compléter l’équipe", slot: { zone: "xi", index: s.xi.indexOf(null) } };
}
