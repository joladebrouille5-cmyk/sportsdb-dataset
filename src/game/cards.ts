import type { Card, Catalog, Sport, Stats } from "./types";
import { assignAbility } from "./abilities";

/** Stats with the passive rarity bonus (must match pipeline/scoring.py `effective`). */
export function effectiveStats(c: Card): Stats {
  const s = [...c.stats] as Stats;
  if (c.rarity === 1) {
    let b = 0;
    for (let i = 1; i < 4; i++) if (s[i] > s[b]) b = i;
    s[b] = Math.min(99, s[b] + 3);
  } else if (c.rarity === 2) {
    for (let i = 0; i < 4; i++) s[i] = Math.min(99, s[i] + 5);
  }
  return s;
}

export const bestStat = (c: Card) => {
  const s = effectiveStats(c);
  return s.indexOf(Math.max(...s)) as 0 | 1 | 2 | 3;
};

export const statSum = (c: Card) => effectiveStats(c).reduce((a, b) => a + b, 0);

export function makeCatalog(cards: Card[]): Catalog {
  const empty = () => [[], [], [], [], []] as Card[][];
  const bucket = { all: empty(), foot: empty(), basket: empty(), mma: empty(), catch: empty() } as Record<Sport | "all", Card[][]>;
  for (const c of cards) {
    c.ab = assignAbility(c);
    bucket.all[c.rarity].push(c);
    bucket[c.sport][c.rarity].push(c);
  }
  return { cards, byId: new Map(cards.map((c) => [c.id, c])), bucket };
}
