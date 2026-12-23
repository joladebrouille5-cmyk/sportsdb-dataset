/**
 * What the team screen weighs before it changes a squad: what each card of the club would bring to a place,
 * where a card is worth the most, and who moves. Pure functions, over `squad.ts` and `chemistry.ts`.
 */
import type { Card, Catalog } from "../data/types";
import { chemistryFactor, lineUpChemistry } from "./chemistry";
import { fit, FORMATIONS } from "./formations";
import { placeCard, squadNote, type Squad, type SlotRef } from "./squad";

/**
 * What a squad is worth: its rating and its collectif, as the screen shows them, and `value`, what places and cards
 * are ranked by: the mean over the eleven places of note × fit (0 for an empty one), weighted by the collectif.
 * Not the team's rating, which gives the stars more say and is rounded: one weak player hardly moves it, so that a
 * link more would put him above a far better one.
 */
export interface Rating { note: number; chem: number; value: number }

export function rateSquad(s: Squad, cat: Catalog): Rating {
  const note = squadNote(s, cat);
  const cards = s.xi.map((id) => (id === null ? null : cat.byId.get(id)));
  const chem = lineUpChemistry(s.formation, cards).total;
  // In tenths, as whole numbers: two line-ups of the same worth compare as equal.
  const tenths = FORMATIONS[s.formation].reduce((sum, { pos }, i) => {
    const card = cards[i];
    return card ? sum + Math.round(card.note * fit(card, pos) * 10) : sum;
  }, 0);
  return { note, chem, value: (tenths / (s.xi.length * 10)) * chemistryFactor(chem) };
}

export function findSlot(s: Squad, cardId: string): SlotRef | null {
  for (const zone of ["xi", "bench"] as const) {
    const index = s[zone].indexOf(cardId);
    if (index >= 0) return { zone, index };
  }
  return null;
}

/** A card of the club offered for a place. */
export interface Candidate {
  card: Card;
  /** What the team's rating and collectif would gain, or lose, with him in the place. */
  dNote: number;
  dChem: number;
  gain: number;
  /** Where he stands now: choosing him swaps the two places. */
  at: SlotRef | null;
  /** How the place suits him; 1 on the bench, which has no position. */
  fit: 1 | 0.9 | 0.8;
}

const collator = new Intl.Collator("fr");

/**
 * Every card of the club but the one in the place. Those of the position come first, then those of a
 * neighbouring one, then the others; in each group, the most useful to the team first. Equal gains: the best
 * for the position, then the highest rating. The bench has no position: one group, everyone in it.
 */
export function candidatesFor(s: Squad, ref: SlotRef, owned: Card[], cat: Catalog): Candidate[] {
  const now = rateSquad(s, cat);
  const pos = ref.zone === "xi" ? FORMATIONS[s.formation][ref.index]!.pos : null;
  const occupant = s[ref.zone][ref.index];
  const places = new Map<string, SlotRef>();
  for (const zone of ["xi", "bench"] as const) {
    s[zone].forEach((id, index) => id !== null && places.set(id, { zone, index }));
  }
  return owned
    .filter((card) => card.id !== occupant)
    .map((card): Candidate => {
      const then = rateSquad(placeCard(s, card.id, ref), cat);
      return {
        card,
        dNote: then.note - now.note,
        dChem: then.chem - now.chem,
        gain: then.value - now.value,
        at: places.get(card.id) ?? null,
        fit: pos ? fit(card, pos) : 1,
      };
    })
    .sort(
      (a, b) =>
        b.fit - a.fit ||
        b.gain - a.gain ||
        b.card.note - a.card.note ||
        collator.compare(a.card.name, b.card.name),
    );
}

/**
 * The starting place where the team gains the most with this card, among those of his position, or among all
 * of them when the formation has none. Equal places: the first.
 */
export function bestSlotFor(s: Squad, card: Card, cat: Catalog): SlotRef {
  const slots = FORMATIONS[s.formation];
  const all = slots.map((_, index) => index);
  const own = all.filter((i) => slots[i]!.pos === card.pos);
  let best: { index: number; value: number } | null = null;
  for (const index of own.length > 0 ? own : all) {
    const value = rateSquad(placeCard(s, card.id, { zone: "xi", index }), cat).value;
    if (!best || value > best.value) best = { index, value };
  }
  return { zone: "xi", index: best!.index };
}

export function sameSquad(a: Squad, b: Squad): boolean {
  const same = (x: (string | null)[], y: (string | null)[]) => x.length === y.length && x.every((id, i) => id === y[i]);
  return a.formation === b.formation && same(a.xi, b.xi) && same(a.bench, b.bench);
}

/** The cards that stand elsewhere in `next` than in `prev`, in the order of their new places: pitch, then bench. */
export function movedCards(prev: Squad, next: Squad): string[] {
  return (["xi", "bench"] as const).flatMap((zone) =>
    next[zone].filter((id, i): id is string => id !== null && prev[zone][i] !== id),
  );
}
