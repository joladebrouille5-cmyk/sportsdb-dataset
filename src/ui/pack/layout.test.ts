import { describe, expect, it } from "vitest";
import { HAND } from "../../economy/opening";
import { CARD_RATIO, layoutOf, MINI_RATIO, TAG, type OpeningLayout, type Spot, type StageSize } from "./layout";

const stages: Record<string, StageSize> = {
  "360×640": { width: 360, height: 640, top: 56, bottom: 556 },
  "360×640 avec ses barres": { width: 360, height: 640, top: 80, bottom: 508 },
  "412×915": { width: 412, height: 915, top: 88, bottom: 807 },
  "430×932": { width: 430, height: 932, top: 100, bottom: 816 },
};
const packs = [
  { count: 1, hero: true }, { count: 2, hero: true }, { count: 5, hero: true }, { count: 6, hero: true }, { count: 16, hero: true },
  { count: 1, hero: false }, { count: 3, hero: false }, { count: 5, hero: false }, { count: 6, hero: false },
];
const cases = Object.entries(stages).flatMap(([name, stage]) =>
  packs.map((p) => [`${name}, ${p.count} cartes${p.hero ? " avec un Or" : ""}`, stage, p.count, p.hero] as const),
);

const box = (l: OpeningLayout, i: number, s: Spot) => {
  const hero = l.hero && i === 0;
  const w = (hero ? l.heroWidth : l.cardWidth) * s.scale;
  const h = w * (hero || !l.mini ? CARD_RATIO : MINI_RATIO);
  return { left: s.x - w / 2, right: s.x + w / 2, top: s.y - h / 2, bottom: s.y + h / 2 + (hero ? TAG.hero : TAG.card) };
};

describe("layoutOf", () => {
  it.each(cases)("%s : au résumé, tout tient en largeur et rien ne se chevauche", (_, stage, count, hero) => {
    const l = layoutOf(count, hero, stage);
    const boxes = l.summary.map((s, i) => box(l, i, s));
    expect(boxes).toHaveLength(count);
    boxes.forEach((a, i) => {
      expect(a.left).toBeGreaterThanOrEqual(8);
      expect(a.right).toBeLessThanOrEqual(stage.width - 8);
      expect(a.top).toBeGreaterThanOrEqual(stage.top - 0.01);
      for (const b of boxes.slice(i + 1)) {
        expect(a.right <= b.left + 0.01 || b.right <= a.left + 0.01 || a.bottom <= b.top + 0.01 || b.bottom <= a.top + 0.01).toBe(true);
      }
    });
    // What does not fit in height scrolls: the content says how far it goes.
    expect(Math.max(...boxes.map((b) => b.bottom))).toBeLessThanOrEqual(stage.top + l.contentHeight + 0.01);
    if (count <= 6) expect(l.contentHeight).toBeLessThanOrEqual(stage.bottom - stage.top + 0.01);
  });
  it.each(cases)("%s : les cartes gardent une taille lisible, dans l'ordre de lecture", (_, stage, count, hero) => {
    const l = layoutOf(count, hero, stage);
    if (hero) expect(l.heroWidth).toBeGreaterThanOrEqual(180);
    if (count > 1) expect(l.cardWidth).toBeGreaterThanOrEqual(l.mini ? 64 : 100);
    const read = l.summary.slice(hero ? 1 : 0);
    read.slice(1).forEach((s, i) => expect(s.y > read[i]!.y + 1 || s.x > read[i]!.x).toBe(true));
  });
  it.each(cases)("%s : l'éventail reste à l'écran, sous la carte révélée", (_, stage, count, hero) => {
    const l = layoutOf(count, hero, stage);
    const n = Math.min(HAND, count - (hero ? 1 : 0));
    const hand = l.hand(n);
    expect(hand).toHaveLength(n);
    for (const s of hand) {
      const w = l.cardWidth * s.scale;
      expect(s.x - w / 2).toBeGreaterThanOrEqual(0);
      expect(s.x + w / 2).toBeLessThanOrEqual(stage.width);
      expect(s.y + (w * MINI_RATIO) / 2).toBeLessThanOrEqual(stage.height);
      if (hero) expect(s.y - (w * MINI_RATIO) / 2).toBeGreaterThanOrEqual(box(l, 0, l.summary[0]!).bottom - TAG.hero - 24);
      expect(s.scale).toBeGreaterThanOrEqual(1);
    }
    // It opens evenly around its middle.
    expect(hand.reduce((sum, s) => sum + s.turn, 0)).toBeCloseTo(0);
  });
  it("une partie de l'éventail suffit : deux cartes sont côte à côte", () => {
    const [a, b] = layoutOf(3, true, stages["412×915"]!).hand(2);
    expect(a!.x).toBeLessThan(b!.x);
  });
});
