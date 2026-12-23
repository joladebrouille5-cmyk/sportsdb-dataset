/**
 * Where the cards of an opening stand, on this phone: alone in the light, held in a hand, and in the summary. Pure: the
 * cards are drawn once, at the size of their place in the summary, and the timeline only moves them.
 */
import { HAND } from "../../economy/opening";

/** Height of a card for a width of 1: the card itself, and the short one of the pitch (card.css). */
export const CARD_RATIO = 1.46;
export const MINI_RATIO = 1.3;
/** Height kept under a card for its tag, « Nouveau » or its sale value. */
export const TAG = { hero: 26, card: 20 };

/** The screen in CSS pixels, and the part of it the summary may take: under the title, above the button. */
export interface StageSize { width: number; height: number; top: number; bottom: number }

/** The centre of a card on the screen, its size against the one it is drawn at, and its lean in degrees. */
export interface Spot { x: number; y: number; scale: number; turn: number }

export interface OpeningLayout {
  hero: boolean;
  heroWidth: number;
  cardWidth: number;
  /** The cards after the first are the short ones. */
  mini: boolean;
  /** Where the best card turns over. */
  reveal: Spot;
  /** One place per card, in the order of the plan. */
  summary: Spot[];
  /** Height of the summary from `top`: past the bottom of its area, it scrolls. */
  contentHeight: number;
  /** A hand of `n` cards, from left to right. */
  hand(n: number): Spot[];
}

const SIDE = 12;
const GAP = 6;
const ROW_GAP = 6;
const HERO_GAP = 14;
const HERO_MAX = 250;
const HERO_MIN = 180;
/** A short card is read from 64 px (MiniCard); widest one of a row, and widest card of a pack without Or. */
const MINI_MIN = 64;
const MINI_MAX = 88;
const CARD_MAX = 124;

const chunk = (n: number, size: number) => Array.from({ length: Math.ceil(n / size) }, (_, r) => Math.min(size, n - r * size));

export function layoutOf(count: number, hero: boolean, stage: StageSize): OpeningLayout {
  const { width, height, top, bottom } = stage;
  const free = bottom - top;
  const others = count - (hero ? 1 : 0);
  const mini = hero || others > 3;
  const columns = hero ? Math.max(1, Math.min(HAND, others)) : Math.min(3, Math.max(1, others));
  const gap = mini ? GAP : 10;
  const room = (width - 2 * SIDE - (columns - 1) * gap) / columns;
  const rows = others > 0 ? chunk(others, columns) : [];
  // On a short phone the best card keeps its size, and the ones under it give way.
  const under = hero ? (free - HERO_MIN * CARD_RATIO - TAG.hero - HERO_GAP) / Math.max(1, rows.length) - TAG.card : Infinity;
  const widest = Math.min(room, hero ? MINI_MAX : CARD_MAX, under / MINI_RATIO);
  const cardWidth = Math.floor(mini ? Math.max(MINI_MIN, widest) : widest);
  const cardHeight = cardWidth * (mini ? MINI_RATIO : CARD_RATIO);
  const rowsHeight = rows.length * (cardHeight + TAG.card) + Math.max(0, rows.length - 1) * ROW_GAP;

  const heroRoom = (free - TAG.hero - (others > 0 ? HERO_GAP + rowsHeight : 0)) / CARD_RATIO;
  const heroWidth = Math.floor(Math.max(HERO_MIN, Math.min(HERO_MAX, width * 0.64, heroRoom)));
  const heroHeight = heroWidth * CARD_RATIO;

  const contentHeight =
    (hero ? heroHeight + TAG.hero + (others > 0 ? HERO_GAP : 0) : 0) + rowsHeight;
  // A little above the middle of what is left: the eye expects the weight there.
  let y = top + Math.max(0, free - contentHeight) * 0.42;
  const start = y;
  const summary: Spot[] = [];
  if (hero) {
    summary.push({ x: width / 2, y: y + heroHeight / 2, scale: 1, turn: 0 });
    y += heroHeight + TAG.hero + HERO_GAP;
  }
  for (const row of rows) {
    const left = (width - row * cardWidth - (row - 1) * gap) / 2;
    for (let i = 0; i < row; i++) {
      summary.push({ x: left + cardWidth / 2 + i * (cardWidth + gap), y: y + cardHeight / 2, scale: 1, turn: 0 });
    }
    y += cardHeight + TAG.card + ROW_GAP;
  }

  const hand = (n: number): Spot[] => {
    // Under the best card when there is one, else in the middle of the stage.
    const from = hero ? start + heroHeight : top;
    const floor = hero ? height - 12 : bottom + 20;
    const ratio = mini ? MINI_RATIO : CARD_RATIO;
    const drop = 14;
    const held = Math.max(cardWidth, Math.min(width * (hero ? 0.31 : 0.4), 168, (floor - from - drop) / ratio));
    const step = n > 1 ? Math.min(held * 0.7, (width - 36 - held) / (n - 1)) : 0;
    const middle = Math.min((from + floor) / 2, floor - (held * ratio) / 2 - drop);
    return Array.from({ length: n }, (_, i) => {
      const off = i - (n - 1) / 2;
      return {
        x: width / 2 + off * step,
        // Held like a hand of cards: the outer ones lean out and stand lower.
        y: middle + (off * off * drop) / Math.max(1, ((n - 1) / 2) ** 2),
        scale: held / cardWidth,
        turn: off * (n > 3 ? 5 : 7),
      };
    });
  };

  return {
    hero,
    heroWidth,
    cardWidth,
    mini,
    reveal: { x: width / 2, y: Math.max(top + heroHeight / 2, height * 0.45), scale: 1, turn: 0 },
    summary,
    contentHeight: start - top + contentHeight,
    hand,
  };
}
