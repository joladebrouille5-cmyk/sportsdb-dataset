/**
 * The collectif a club's cards can be lined up to. A search, not a proof: what it returns is the collectif of a team
 * it has made, so the club can reach at least that; a better arrangement may exist. Pure and without chance.
 */
import type { Card } from "../data/types";
import { lineUpChemistry } from "./chemistry";
import { fit, FORMATIONS, type FormationId } from "./formations";

/** How many clubs, leagues and countries, the most present first, a team is built around. */
const CENTRES = 6;

/**
 * The best collectif found for `cards` in `formation`, the goalkeeper in goal, or the first found that reaches
 * `enough`.
 */
export function reachableChemistry(cards: readonly Card[], formation: FormationId, enough: number): number {
  const slots = FORMATIONS[formation];
  const may = (card: Card, i: number) => (card.pos === "G") === (slots[i]!.pos === "G");
  const score = (xi: (Card | null)[]) => {
    const { total, perSlot } = lineUpChemistry(formation, xi);
    return { total, points: perSlot.reduce((a, b) => a + b, 0) };
  };

  // The groups of cards that link: same club, same league, same country.
  const groups = new Map<string, Card[]>();
  for (const card of cards) {
    for (const key of [card.club && `c:${card.club}`, card.league && `l:${card.league}`, card.nation && `n:${card.nation}`]) {
      if (!key) continue;
      const held = groups.get(key);
      if (held) held.push(card);
      else groups.set(key, [card]);
    }
  }
  const centres = [...groups.values()].sort((a, b) => b.length - a.length).slice(0, CENTRES);

  let best = 0;
  for (const centre of centres) {
    // A first team of the group, every one at his position while it can be; the holes take whoever is left.
    const xi: (Card | null)[] = slots.map(() => null);
    const used = new Set<Card>();
    for (const [pool, atHome] of [[centre, true], [centre, false], [cards, true], [cards, false]] as const) {
      slots.forEach((slot, i) => {
        if (xi[i]) return;
        const card = pool.find((c) => !used.has(c) && may(c, i) && (!atHome || fit(c, slot.pos) === 1));
        if (!card) return;
        xi[i] = card;
        used.add(card);
      });
    }
    let reached = score(xi);
    // Then every exchange that brings something, until none does.
    let moved = true;
    while (moved && reached.total < enough) {
      moved = false;
      for (let i = 0; i < slots.length && reached.total < enough; i++) {
        for (const card of cards) {
          const held = xi[i];
          if (card === held || !may(card, i)) continue;
          const from = xi.indexOf(card);
          if (from >= 0 && held && !may(held, from)) continue;
          if (from >= 0) xi[from] = held ?? null;
          xi[i] = card;
          const trial = score(xi);
          if (trial.points > reached.points) {
            reached = trial;
            moved = true;
          } else {
            xi[i] = held ?? null;
            if (from >= 0) xi[from] = card;
          }
        }
      }
    }
    best = Math.max(best, reached.total);
    if (best >= enough) return best;
  }
  return best;
}
