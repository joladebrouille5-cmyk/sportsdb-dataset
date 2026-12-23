/** What an opening shows, worked out before it starts: the order of the reveals and the figures of its summary. */
import type { Save } from "../core/save";
import type { Card, Catalog } from "../data/types";
import type { PendingPack } from "./packs";
import { quickSellValue } from "./wallet";

export interface OpenedCard {
  card: Card;
  /** The coins a card already owned is sold for; null for a new card. */
  sale: number | null;
}

export interface OpeningPlan {
  /** Best first: the order of the summary. */
  cards: OpenedCard[];
  /** The first card is an Or or an Élite: it comes last, alone, after its clues. */
  hero: boolean;
  /** The order the others come out of the pack in, by their places in `cards`: from the weakest to the best. */
  out: number[];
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
  const hero = cards.length > 0 && cards[0]!.card.rarity >= 2;
  const out = cards.map((_, i) => i).slice(hero ? 1 : 0).reverse();
  return { cards, hero, out, coins: cards.reduce((sum, c) => sum + (c.sale ?? 0), 0) };
}
