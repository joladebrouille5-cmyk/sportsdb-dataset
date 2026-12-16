import { bestStat, effectiveStats, statSum } from "./cards";
import { TEAM_BUDGET, TEAM_SIZE } from "./constants";
import type { Card, Catalog, Level, StatIndex } from "./types";
import type { Rng } from "./rng";
import { shuffle } from "./rng";

function randomTeam(pool: Card[], rng: Rng): Card[] | null {
  const team: Card[] = [];
  let budget = TEAM_BUDGET;
  for (const c of shuffle(rng, pool)) {
    const slotsLeft = TEAM_SIZE - team.length - 1;
    if (c.cost + slotsLeft <= budget) {
      team.push(c);
      budget -= c.cost;
      if (team.length === TEAM_SIZE) return team;
    }
  }
  return null;
}

/** AI team within the 15-energy budget. Facile: C/PC, random; Normal: up to Rare, decent; Difficile: everything, best of many. */
export function aiTeam(cat: Catalog, level: Level, rng: Rng): Card[] {
  const b = cat.bucket.all;
  const pool = level === 0 ? [...b[0], ...b[1]] : level === 1 ? [...b[0], ...b[1], ...b[2]] : cat.cards;
  const tries = level === 2 ? 400 : level === 1 ? 4 : 1;
  let best: Card[] | null = null;
  let bestVal = -1;
  for (let i = 0; i < tries || !best; i++) {
    const t = randomTeam(pool, rng);
    if (!t) continue;
    const v = t.reduce((a, c) => a + statSum(c), 0);
    if (v > bestVal) [best, bestVal] = [t, v];
  }
  return best!;
}

const peak = (c: Card) => Math.max(...effectiveStats(c));

export function aiChooseCard(hand: Card[], level: Level, rng: Rng, asLeader: boolean): Card {
  if (level === 0 || rng() < 0.15) return hand[Math.floor(rng() * hand.length)];
  const key = asLeader ? peak : statSum;
  const sorted = [...hand].sort((a, b) => key(b) - key(a));
  // Normal plays a strong card but not always the strongest; Difficile always the strongest.
  return level === 1 ? sorted[Math.min(sorted.length - 1, Math.floor(rng() * 2))] : sorted[0];
}

export const aiChooseStat = (c: Card): StatIndex => bestStat(c);

/** Stat giving `own` the best margin against `opp` (excluding `exclude`), only if it wins. */
export function winningStat(own: Card, opp: Card, exclude?: StatIndex): StatIndex | undefined {
  const a = effectiveStats(own), b = effectiveStats(opp);
  let best: StatIndex | undefined;
  let margin = 0;
  for (let i = 0 as StatIndex; i < 4; i = (i + 1) as StatIndex) {
    if (i === exclude) continue;
    if (a[i] - b[i] > margin) [best, margin] = [i, a[i] - b[i]];
  }
  return best;
}
