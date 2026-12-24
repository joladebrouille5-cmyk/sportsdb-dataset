import { describe, expect, it } from "vitest";
import { CARD_RATIO, layoutOf, MINI_RATIO, TAG, type OpeningLayout, type Spot, type StageSize } from "./layout";

const stages: Record<string, StageSize> = {
  "360×640": { width: 360, height: 640, top: 56, bottom: 556, floor: 628, pack: { width: 230, top: 114.6 } },
  "360×640 avec ses barres": { width: 360, height: 640, top: 80, bottom: 508, floor: 580, pack: { width: 220, top: 121.8 } },
  "412×915": { width: 412, height: 915, top: 88, bottom: 807, floor: 879, pack: { width: 262, top: 212.3 } },
  "430×932": { width: 430, height: 932, top: 100, bottom: 816, floor: 888, pack: { width: 262, top: 219.8 } },
};
const packs = [
  { count: 1, hero: true }, { count: 2, hero: true }, { count: 5, hero: true }, { count: 6, hero: true }, { count: 16, hero: true },
  { count: 1, hero: false }, { count: 3, hero: false }, { count: 5, hero: false }, { count: 6, hero: false },
];
const outOf = (count: number, hero: boolean) => count - (hero ? 1 : 0);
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
  it.each(cases)("%s : chaque carte sort du sachet en entier, assez grande pour être lue", (_, stage, count, hero) => {
    const l = layoutOf(count, hero, stage);
    const h = l.showWidth * CARD_RATIO;
    expect(l.showWidth).toBeGreaterThanOrEqual(165);
    expect(l.show.x).toBe(stage.width / 2);
    expect(l.show.y - h / 2).toBeGreaterThanOrEqual(stage.top - 0.01);
    // Clear of the mouth: it can pass in front of the pouch from there.
    expect(l.show.y + h / 2).toBeLessThanOrEqual(l.mouth);
    // It starts wholly behind the foil, narrower than the pouch.
    const inside = l.showWidth * l.hidden.scale;
    expect(inside).toBeLessThan(stage.pack.width * 0.9);
    expect(l.hidden.y - (inside * CARD_RATIO) / 2).toBeGreaterThan(l.mouth + 8);
    expect(l.sink).toBeGreaterThan(0);
  });
  it.each(cases)("%s : la rangée tient au pied de l'écran, sous la bouche du sachet", (_, stage, count, hero) => {
    const l = layoutOf(count, hero, stage);
    const n = outOf(count, hero);
    expect(l.row).toHaveLength(n);
    const h = l.cardWidth * (l.mini ? MINI_RATIO : CARD_RATIO);
    l.row.forEach((s, k) => {
      expect(s.x - l.cardWidth / 2).toBeGreaterThanOrEqual(8);
      expect(s.x + l.cardWidth / 2).toBeLessThanOrEqual(stage.width - 8);
      expect(s.y - h / 2).toBeGreaterThanOrEqual(l.mouth + 24);
      expect(s.y + h / 2 + TAG.card).toBeLessThanOrEqual(stage.floor + 0.01);
      // Past its neighbour by the width of a rating, at least: every card can still be told.
      if (k > 0) expect(s.x - l.row[k - 1]!.x).toBeGreaterThanOrEqual(18);
    });
  });
  it("les étiquettes restent toutes quand elles ont la place, une à la fois sinon", () => {
    expect(layoutOf(5, true, stages["360×640"]!).crowded).toBe(false);
    expect(layoutOf(3, false, stages["360×640"]!).crowded).toBe(false);
    expect(layoutOf(16, true, stages["412×915"]!).crowded).toBe(true);
  });
});
