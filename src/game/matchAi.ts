import type { Catalog, Level } from "./types";
import type { Rng } from "./rng";
import { pick, shuffle } from "./rng";
import { applyPlays, canPlay, standing, TURNS, type Match, type Play, type Side } from "./match";
import { autoDeck } from "./deck";

/** How good a position is for `side`: lanes held (decisive at the end) plus clamped margins (≈ one strong card). */
export function evaluate(m: Match, cat: Catalog, side: Side): number {
  const { lanes } = standing(m, cat);
  const late = m.turn >= TURNS;
  let s = 0;
  for (const [a, b] of lanes) {
    const d = side === 0 ? a - b : b - a;
    s += Math.max(-90, Math.min(90, d)) + (d > 0 ? (late ? 220 : 45) : d < 0 ? (late ? -220 : -45) : 0);
  }
  return s;
}

function legalMoves(m: Match, cat: Catalog, side: Side, staged: Play[]): Play[] {
  const out: Play[] = [];
  for (const h of m.hand[side]) for (let li = 0; li < 3; li++) if (canPlay(m, cat, side, staged, h.id, li)) out.push({ id: h.id, lane: li });
  return out;
}

function randomPlan(m: Match, cat: Catalog, side: Side, rng: Rng, keep = 1): Play[] {
  const plan: Play[] = [];
  for (const h of shuffle(rng, m.hand[side])) {
    if (rng() > keep) continue;
    const lanes = [0, 1, 2].filter((li) => canPlay(m, cat, side, plan, h.id, li));
    if (lanes.length) plan.push({ id: h.id, lane: pick(rng, lanes) });
  }
  return plan;
}

function greedyPlan(m: Match, cat: Catalog, side: Side): Play[] {
  const plan: Play[] = [];
  for (;;) {
    let best: Play | null = null, bestScore = -Infinity;
    for (const mv of legalMoves(m, cat, side, plan)) {
      const sc = evaluate(applyPlays(m, cat, side, [...plan, mv]), cat, side) + 1.5 * cat.byId.get(mv.id)!.cost;
      if (sc > bestScore) [best, bestScore] = [mv, sc];
    }
    if (!best) return plan;
    plan.push(best);
  }
}

/** The AI decides from the position at the start of the turn: it never sees the player's hidden plays. */
export function aiPlays(m: Match, cat: Catalog, side: Side, level: Level, rng: Rng): Play[] {
  if (level === 0) return randomPlan(m, cat, side, rng, 0.75);
  const greedy = greedyPlan(m, cat, side);
  if (level === 1) return greedy;
  const score = (p: Play[]) =>
    evaluate(applyPlays(m, cat, side, p), cat, side) + 3 * p.reduce((a, x) => a + cat.byId.get(x.id)!.cost, 0);
  let best = greedy, bestScore = score(greedy);
  for (let i = 0; i < 150; i++) {
    const p = randomPlan(m, cat, side, rng);
    const s = score(p);
    if (s > bestScore) [best, bestScore] = [p, s];
  }
  return best;
}

/** Opponent decks: Facile = Communes/Peu communes, Normal = up to Rare, Difficile = everything. */
const AI_POOL: Record<Level, number[]> = { 0: [26, 8, 0, 0, 0], 1: [26, 10, 2, 0, 0], 2: [20, 14, 9, 3, 1] };
export function aiDeck(cat: Catalog, level: Level, rng: Rng): number[] {
  const pool = AI_POOL[level].flatMap((n, r) => shuffle(rng, cat.bucket.all[r]).slice(0, n));
  return autoDeck(pool);
}
