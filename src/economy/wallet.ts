/** Coins: what a card sells for and what a match pays. Pure functions. */
import { inSquad } from "../club/squad";
import type { Save } from "../core/save";
import type { Card, Catalog, Rarity } from "../data/types";

/** Per rarity: the notes it covers and what they sell for, from the lowest to the highest. */
const SALE: Record<Rarity, { notes: [number, number]; coins: [number, number] }> = {
  0: { notes: [52, 64], coins: [50, 70] },
  1: { notes: [65, 74], coins: [80, 140] },
  2: { notes: [75, 84], coins: [150, 400] },
  3: { notes: [85, 97], coins: [1500, 2000] },
};

/** Linear in the note within the rarity, rounded to 5. A note outside the range sells like its nearest end. */
export function quickSellValue(card: Card): number {
  const { notes: [low, high], coins: [min, max] } = SALE[card.rarity];
  const note = Math.min(high, Math.max(low, card.note));
  return Math.round((min + ((max - min) * (note - low)) / (high - low)) / 5) * 5;
}

/** Whether a card can be sold: "no" when the club does not own it, "team" for a starter or a substitute of any team. */
export function forSale(s: Pick<Save, "owned" | "squads">, cardId: string): "yes" | "team" | "no" {
  if (!Object.hasOwn(s.owned, cardId)) return "no";
  return Object.values(s.squads).some((q) => inSquad(q, cardId)) ? "team" : "yes";
}

/** Sells an owned card that is for sale; otherwise returns the same save. */
export function sellCard(s: Save, cardId: string, cat: Catalog): Save {
  const card = cat.byId.get(cardId);
  if (!card || forSale(s, cardId) !== "yes") return s;
  const { [cardId]: _sold, ...owned } = s.owned;
  return { ...s, coins: s.coins + quickSellValue(card), owned };
}

const BASE_REWARD = { V: 250, N: 190, D: 150 } as const;

/** 150 to 400 coins: 7 % more per division climbed, from 10 to 1. */
export function matchReward(division: number, outcome: "V" | "N" | "D"): number {
  const climbed = 10 - Math.min(10, Math.max(1, division));
  // In hundredths first, so that a half is rounded the same way every time.
  return Math.min(400, Math.round((BASE_REWARD[outcome] * (100 + 7 * climbed)) / 100));
}
