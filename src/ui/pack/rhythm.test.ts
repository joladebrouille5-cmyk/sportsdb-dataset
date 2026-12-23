import { describe, expect, it } from "vitest";
import type { OpeningPlan } from "../../economy/opening";
import { HAND } from "../../economy/opening";
import { HUSH, rhythmOf } from "./rhythm";

/** A plan of cards of these rarities, the best first, as planOpening lays it out. */
function plan(rarities: number[]): OpeningPlan {
  const sorted = [...rarities].sort((a, b) => b - a);
  const cards = sorted.map((rarity) => ({ card: { rarity }, sale: null })) as unknown as OpeningPlan["cards"];
  const hero = sorted[0]! >= 2;
  const others = sorted.map((_, i) => i).slice(hero ? 1 : 0);
  const hands: OpeningPlan["hands"] = [];
  for (let i = 0; i < others.length; i += HAND) {
    const hand = others.slice(i, i + HAND);
    hands.push({ stars: hand.filter((c) => sorted[c]! >= 2).reverse(), rest: hand.filter((c) => sorted[c]! < 2) });
  }
  return { cards, hero, hands, coins: 0 };
}

/** Every mix of rarities in a pack of `size`. */
function mixes(size: number, from = 0): number[][] {
  if (size === 0) return [[]];
  return [0, 1, 2, 3].filter((r) => r >= from).flatMap((r) => mixes(size - 1, r).map((m) => [r, ...m]));
}
const packs = [1, 2, 3, 5, 6].flatMap((n) => mixes(n));
const best = (m: number[]) => Math.max(...m);

describe("rhythmOf", () => {
  it("6 secondes au plus pour un pack de Bronze et d'Argent", () => {
    for (const m of packs.filter((p) => best(p) < 2)) expect(rhythmOf(plan(m)).end).toBeLessThanOrEqual(6);
  });
  it("14 secondes au plus dès qu'il y a un Or ou un Élite, même avec six Élite, et pour les seize de bienvenue", () => {
    for (const m of packs) expect(rhythmOf(plan(m)).end, m.join()).toBeLessThanOrEqual(14.0001);
    expect(rhythmOf(plan([2, ...Array<number>(15).fill(0)])).end).toBeLessThanOrEqual(14);
  });
  it("une demi-seconde de silence avant un Élite, jamais avant un Or", () => {
    expect(HUSH).toBe(0.5);
    const elite = rhythmOf(plan([3, 1, 1, 0, 0])).reveal!;
    expect(elite.turn - elite.hush).toBeCloseTo(HUSH);
    const gold = rhythmOf(plan([2, 1, 1, 0, 0])).reveal!;
    expect(gold.turn).toBe(gold.hush);
  });
  it("le deuxième Élite d'un pack a aussi son silence, pas l'Or qui le précède", () => {
    const { stars } = rhythmOf(plan([3, 3, 2, 0, 0])).hands[0]!;
    expect(stars.map((s) => Number((s.turn - s.at).toFixed(3)))).toEqual([0, HUSH]);
  });
  it("pas d'indices sans Or ni Élite", () => {
    const r = rhythmOf(plan([1, 0, 0]));
    expect([r.clues, r.reveal]).toEqual([null, null]);
  });
  it("les temps se suivent dans l'ordre", () => {
    for (const m of packs) {
      const r = rhythmOf(plan(m));
      const times = [
        0, r.burst,
        ...(r.clues ? [r.clues.at, r.clues.flag, r.clues.badge, r.clues.note] : []),
        ...(r.reveal ? [r.reveal.at, r.reveal.hush, r.reveal.turn] : []),
        ...r.hands.flatMap((h) => [h.deal, ...h.stars.flatMap((s) => [s.at, s.turn]), ...(h.rest === null ? [] : [h.rest]), h.end]),
        r.summary, r.end,
      ];
      expect(times, m.join()).toEqual([...times].sort((a, b) => a - b));
    }
  });
});
