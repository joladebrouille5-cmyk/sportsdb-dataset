/** What an opening shows, worked out before it starts: the order of the reveals and the figures of its summary. */
import type { Save } from "../core/save";
import type { Card, Catalog } from "../data/types";
import type { PendingPack } from "./packs";
import { quickSellValue } from "./wallet";

/** Cards held in one hand: a larger pack is dealt in waves. */
export const HAND = 5;

export interface OpenedCard {
  card: Card;
  /** The coins a card already owned is sold for; null for a new card. */
  sale: number | null;
}

/** Cards dealt together, by their places in `OpeningPlan.cards`. */
export interface Hand {
  /** The Or and Élite, which turn over one by one, the best last. */
  stars: number[];
  /** The others, which turn over together, the best first. */
  rest: number[];
}

export interface OpeningPlan {
  /** Best first: the order of the summary. */
  cards: OpenedCard[];
  /** The first card is an Or or an Élite: it has its clues and turns over alone. It is in no hand. */
  hero: boolean;
  hands: Hand[];
  /** What the duplicates bring in all. */
  coins: number;
}

/**
 * The plan of a pack for a club that owns `owned`: read it before `revealPack`, which sells the duplicates it marks.
 * A card gone from the catalogue is left out, as `revealPack` does.
 */
export function planOpening(pack: PendingPack, owned: Save["owned"], cat: Catalog): OpeningPlan {
  const cards = pack.cards
    .flatMap((id) => cat.byId.get(id) ?? [])
    .sort((a, b) => b.rarity - a.rarity || b.note - a.note || Number(b.id === pack.best) - Number(a.id === pack.best))
    .map((card): OpenedCard => ({ card, sale: Object.hasOwn(owned, card.id) ? quickSellValue(card) : null }));
  const isStar = (i: number) => cards[i]!.card.rarity >= 2;
  const hero = cards.length > 0 && isStar(0);
  const others = cards.map((_, i) => i).slice(hero ? 1 : 0);
  const hands: Hand[] = [];
  for (let i = 0; i < others.length; i += HAND) {
    const hand = others.slice(i, i + HAND);
    hands.push({ stars: hand.filter(isStar).reverse(), rest: hand.filter((c) => !isStar(c)) });
  }
  return { cards, hero, hands, coins: cards.reduce((sum, c) => sum + (c.sale ?? 0), 0) };
}
