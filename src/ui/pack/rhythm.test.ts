import { describe, expect, it } from "vitest";
import type { OpeningPlan } from "../../economy/opening";
import { HUSH, rhythmOf, stepAt } from "./rhythm";

/** A plan of cards of these rarities, the best first, as planOpening lays it out. */
function plan(rarities: number[]): OpeningPlan {
  const sorted = [...rarities].sort((a, b) => b - a);
  const hero = sorted[0]! >= 2;
  return {
    cards: sorted.map((rarity) => ({ card: { rarity }, sale: null })) as unknown as OpeningPlan["cards"],
    hero,
    out: sorted.map((_, i) => i).slice(hero ? 1 : 0).reverse(),
    coins: 0,
  };
}

/** Every mix of rarities in a pack of `size`. */
function mixes(size: number, from = 0): number[][] {
  if (size === 0) return [[]];
  return [0, 1, 2, 3].filter((r) => r >= from).flatMap((r) => mixes(size - 1, r).map((m) => [r, ...m]));
}
const packs = [1, 2, 3, 5, 6].flatMap((n) => mixes(n));
const best = (m: number[]) => Math.max(...m);
const WELCOME = [2, ...Array<number>(5).fill(1), ...Array<number>(10).fill(0)];
const lengths = (m: number[]) => rhythmOf(plan(m)).cards.map((c) => c.leave - c.at);

describe("rhythmOf", () => {
  it("7 secondes au plus pour un pack de Bronze et d'Argent", () => {
    for (const m of packs.filter((p) => best(p) < 2)) expect(rhythmOf(plan(m)).end, m.join()).toBeLessThanOrEqual(7.0001);
  });
  it("16 secondes au plus dès qu'il y a un Or ou un Élite, même avec six Élite", () => {
    for (const m of packs) expect(rhythmOf(plan(m)).end, m.join()).toBeLessThanOrEqual(16.0001);
  });
  it("20 secondes au plus pour les seize cartes de bienvenue", () => {
    expect(rhythmOf(plan(WELCOME)).end).toBeLessThanOrEqual(20);
  });
  it("environ 0,8 seconde par carte dans un pack de cinq ou six", () => {
    for (const m of packs.filter((p) => p.length >= 5 && best(p) < 2)) {
      // The last one stays longer: its own test is below.
      for (const d of lengths(m).slice(0, -1)) {
        expect(d, m.join()).toBeGreaterThan(0.65);
        expect(d, m.join()).toBeLessThanOrEqual(0.85);
      }
    }
  });
  it("les seize : de plus en plus vite, puis plus lentement pour les trois dernières", () => {
    const d = lengths(WELCOME);
    expect(d).toHaveLength(15);
    const quick = d.slice(0, 12);
    quick.slice(1).forEach((x, i) => expect(x).toBeLessThanOrEqual(quick[i]!));
    expect(quick.at(-1)).toBeLessThan(quick[0]! * 0.6);
    // Long enough to be seen, even at the fastest.
    expect(Math.min(...d)).toBeGreaterThan(0.36);
    expect(d[12]).toBeGreaterThan(d[11]!);
    expect(d[13]).toBeGreaterThan(d[12]!);
    expect(d[14]).toBeGreaterThan(d[13]!);
  });
  it("la lumière annonce la carte : rien pour un Bronze, plus longtemps pour un Or que pour un Argent", () => {
    const cards = rhythmOf(plan([3, 2, 1, 0])).cards;
    const [bronze, silver, gold] = cards.map((c) => c.rise - c.at);
    // The time for the one before to get out of the way.
    expect(bronze).toBeLessThanOrEqual(0.1);
    expect(silver).toBeGreaterThan(bronze! + 0.1);
    expect(gold).toBeGreaterThan(silver! + 0.05);
  });
  it("un Or qui n'est pas la meilleure carte se retourne en arrivant ; un Élite après son silence", () => {
    const cards = rhythmOf(plan([3, 3, 2, 0])).cards;
    const wait = cards.map((c) => c.turn !== null && c.turn - c.there);
    expect(wait[0]).toBe(false);
    expect(wait[1]).toBeLessThanOrEqual(0);
    expect(wait[2]).toBeGreaterThan(0.3);
  });
  it("une demi-seconde de silence avant l'Élite qui ferme le pack, jamais avant un Or", () => {
    expect(HUSH).toBe(0.5);
    const elite = rhythmOf(plan([3, 1, 1, 0, 0])).reveal!;
    expect(elite.turn - elite.hush).toBeCloseTo(HUSH);
    const gold = rhythmOf(plan([2, 1, 1, 0, 0])).reveal!;
    expect(gold.turn).toBe(gold.hush);
  });
  it("sans Or ni Élite, pas d'indices, et la dernière carte reste un peu plus longtemps", () => {
    const r = rhythmOf(plan([1, 0, 0]));
    expect([r.clues, r.reveal]).toEqual([null, null]);
    expect(r.cards[2]!.leave - r.cards[2]!.there).toBeGreaterThan(r.cards[0]!.leave - r.cards[0]!.there + 0.25);
  });
  it("le sachet vide quitte la scène avant les indices", () => {
    for (const m of packs.filter((p) => best(p) >= 2)) {
      const r = rhythmOf(plan(m));
      expect(r.empty).toBeLessThan(r.clues!.flag - 0.4);
      expect(r.empty).toBeGreaterThanOrEqual(r.cards.at(-1)?.leave ?? r.open);
    }
  });
  it("les temps se suivent dans l'ordre", () => {
    for (const m of [...packs, WELCOME]) {
      const r = rhythmOf(plan(m));
      const times = [
        0, r.cut, r.off, r.open,
        ...r.cards.flatMap((c) => [c.at, c.rise, ...(c.turn !== null && c.turn < c.there ? [c.turn, c.there] : [c.there, c.turn ?? c.there]), c.leave]),
        ...(r.clues ? [r.empty, r.clues.at, r.clues.flag, r.clues.badge, r.clues.note] : []),
        ...(r.reveal ? [r.reveal.at, r.reveal.hush, r.reveal.turn] : []),
        r.summary, r.end,
      ];
      expect(times, m.join()).toEqual([...times].sort((a, b) => a - b));
    }
  });
});

describe("stepAt", () => {
  const labels = { idle: 0, cut: 0.16, cards: 1.7, "card-2": 2.5, clues: 4.6, reveal: 4.6, summary: 4.6 };
  it("l'étape en cours", () => {
    expect(stepAt(labels, 0)).toBe("idle");
    expect(stepAt(labels, 0.15)).toBe("idle");
    expect(stepAt(labels, 0.16)).toBe("cut");
    expect(stepAt(labels, 3)).toBe("card-2");
  });
  it("ce qu'un pack n'a pas ne cache pas ce qui suit : au même instant, la dernière étape l'emporte", () => {
    expect(stepAt(labels, 4.6)).toBe("summary");
    expect(stepAt(labels, 9)).toBe("summary");
  });
});
