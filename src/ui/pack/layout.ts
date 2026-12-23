/**
 * Where the pouch and the cards of an opening stand, on this phone: the mouth they rise from, the place where each one is
 * looked at, the row at the foot of the screen, and the summary. Pure: the timeline only moves things to these places.
 */
import { CUT_Y, PICTURE } from "./foil";

/** Height of a card for a width of 1: the card itself, and the short one of the pitch (card.css). */
export const CARD_RATIO = 1.46;
export const MINI_RATIO = 1.3;
/** Height kept under a card for its tag, « Nouveau » or its sale value. */
export const TAG = { hero: 26, card: 20 };

/**
 * The screen in CSS pixels; the part of it the summary may take, under the title and above the button; the lowest a card
 * may go; and the pouch where it waits to be opened.
 */
export interface StageSize {
  width: number;
  height: number;
  top: number;
  bottom: number;
  floor: number;
  pack: { width: number; top: number };
}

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
  /** The height of the mouth once the pouch has gone down by `sink`. */
  mouth: number;
  sink: number;
  /** A card that has come out, large, over the mouth; and the same one before, behind the foil. */
  showWidth: number;
  show: Spot;
  hidden: Spot;
  /** The places at the foot of the screen, in the order the cards come out. */
  row: Spot[];
  /** They overlap too much for each to keep its tag: only the last one shows it. */
  crowded: boolean;
}

/** Cards side by side under the best one. */
const COLUMNS = 5;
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
/** The widest a card is shown as it comes out, and the width it has in the pouch, as a share of the pouch's picture. */
const SHOW_MAX = 256;
const INSIDE = 0.8;
/** What is seen of the pouch over the row, at least; and the room a tag takes before the next card covers it. */
const POUCH_SEEN = 44;
const TAG_ROOM = 56;

const chunk = (n: number, size: number) => Array.from({ length: Math.ceil(n / size) }, (_, r) => Math.min(size, n - r * size));

export function layoutOf(count: number, hero: boolean, stage: StageSize): OpeningLayout {
  const { width, height, top, bottom, floor, pack } = stage;
  const free = bottom - top;
  const others = count - (hero ? 1 : 0);
  const mini = hero || others > 3;
  const columns = hero ? Math.max(1, Math.min(COLUMNS, others)) : Math.min(3, Math.max(1, others));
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

  const rowY = floor - TAG.card - cardHeight / 2;
  const step = others > 1 ? Math.min(cardWidth + gap, (width - 2 * SIDE - cardWidth) / (others - 1)) : 0;
  const row = Array.from({ length: others }, (_, k): Spot => ({ x: width / 2 + (k - (others - 1) / 2) * step, y: rowY, scale: 1, turn: 0 }));

  // The mouth stands as low as the row lets it, on a short phone; the card over it takes what is left up to the head.
  const wanted = Math.min(SHOW_MAX, width * 0.62);
  const mouth = Math.min(rowY - cardHeight / 2 - POUCH_SEEN, Math.max(top + wanted * CARD_RATIO + 8, height * 0.58));
  const showWidth = Math.floor(Math.min(wanted, (mouth - 8 - top) / CARD_RATIO));
  const show: Spot = { x: width / 2, y: mouth - 8 - (showWidth * CARD_RATIO) / 2, scale: 1, turn: 0 };
  const unit = pack.width / PICTURE.width;
  const inside = Math.min(pack.width * INSIDE, showWidth * 0.94);

  return {
    hero,
    heroWidth,
    cardWidth,
    mini,
    reveal: { x: width / 2, y: Math.max(top + heroHeight / 2, height * 0.45), scale: 1, turn: 0 },
    summary,
    contentHeight: start - top + contentHeight,
    mouth,
    sink: mouth - (pack.top + CUT_Y * unit),
    showWidth,
    show,
    hidden: { x: width / 2, y: mouth + 9 * unit + (inside * CARD_RATIO) / 2, scale: inside / showWidth, turn: 0 },
    row,
    crowded: others > 1 && step < TAG_ROOM,
  };
}
