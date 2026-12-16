import type { Card, Catalog, Sport, StatKey } from "./types";
import { parseAbility } from "./abilities";

/** The card's highest stat axis. */
export const bestStat = (c: Card): StatKey =>
  (Object.entries(c.stats) as [StatKey, number][]).reduce((b, x) => (x[1] > b[1] ? x : b))[0];

export function makeCatalog(cards: Card[]): Catalog {
  const empty = () => [[], [], [], [], []] as Card[][];
  const bucket = { all: empty(), foot: empty(), basket: empty(), mma: empty(), catch: empty() } as Record<Sport | "all", Card[][]>;
  for (const c of cards) {
    c.ab = parseAbility(c);
    bucket.all[c.rarity].push(c);
    bucket[c.sport][c.rarity].push(c);
  }
  return { cards, byId: new Map(cards.map((c) => [c.id, c])), bucket };
}
