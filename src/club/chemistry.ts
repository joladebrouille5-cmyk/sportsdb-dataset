/**
 * The collectif: what the linked players of an eleven have in common, from 0 to 100.
 * A link is worth 3 points for the same club, or else 1 for the same league, plus 1 for the same country.
 */
import type { Card, Catalog } from "../data/types";
import { fit, FORMATIONS, type FormationId } from "./formations";
import type { Squad } from "./squad";

/** The strongest thing two players share. */
export type LinkKind = "club" | "ligue" | "nation" | "aucun";
/** `a` and `b` are slot indices, `a < b`. */
export interface Link { a: number; b: number; kind: LinkKind; points: number }
/** `total` from 0 to 100; `perSlot` is each slot's share, from 0 to 8. */
export interface Chemistry { total: number; perSlot: number[]; links: Link[] }

/** The most a slot can count, and the sum over the 11 slots that makes 100. */
const SLOT_CAP = 8;
const FULL = 11 * SLOT_CAP;

export function linkBetween(a: Card, b: Card): { kind: LinkKind; points: number } {
  // What a card does not have links it to nobody.
  const same = (x: string, y: string) => x !== "" && x === y;
  const club = same(a.club, b.club);
  const league = same(a.league, b.league);
  const nation = same(a.nation, b.nation);
  return {
    kind: club ? "club" : league ? "ligue" : nation ? "nation" : "aucun",
    points: (club ? 3 : league ? 1 : 0) + (nation ? 1 : 0),
  };
}

/** The collectif of players already placed on a formation's slots. */
export function lineUpChemistry(formation: FormationId, xi: (Card | null | undefined)[]): Chemistry {
  const slots = FORMATIONS[formation];
  const links: Link[] = [];
  const sums = slots.map(() => 0);
  slots.forEach((slot, a) => {
    const first = xi[a];
    if (!first) return;
    for (const b of slot.links) {
      const second = xi[b];
      if (b < a || !second) continue;
      const { kind, points } = linkBetween(first, second);
      links.push({ a, b, kind, points });
      sums[a]! += points;
      sums[b]! += points;
    }
  });
  const perSlot = slots.map((slot, i) => {
    const card = xi[i];
    if (!card) return 0;
    const points = Math.min(SLOT_CAP, sums[i]!);
    return fit(card, slot.pos) === 1 ? points : points / 2;
  });
  const total = Math.round((100 * perSlot.reduce((a, b) => a + b, 0)) / FULL);
  return { total, perSlot, links };
}

/** A card gone from the catalogue counts as an empty slot. */
export function squadChemistry(s: Squad, cat: Catalog): Chemistry {
  return lineUpChemistry(s.formation, s.xi.map((id) => (id === null ? null : cat.byId.get(id))));
}

/** What the collectif multiplies each starter's stats by: 0,94 at 0, 1 at 50, 1,06 at 100. */
export function chemistryFactor(total: number): number {
  // Whole numbers until the division, so that the three marks come out exact.
  return (9400 + 12 * total) / 10000;
}
