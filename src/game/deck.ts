import { DECK_SIZE } from "./constants";
import type { Card, Catalog, Save } from "./types";
import { effectiveStats } from "./cards";
import { pw } from "./match";

export function validateDeck(ids: number[], save: Save, cat: Catalog): { ok: boolean; reason?: string } {
  if (ids.length !== DECK_SIZE) return { ok: false, reason: `Il faut exactement ${DECK_SIZE} cartes (${ids.length}).` };
  if (new Set(ids).size !== ids.length) return { ok: false, reason: "Une carte ne peut être mise qu'une fois." };
  if (ids.some((id) => !cat.byId.has(id) || !save.owned[id])) return { ok: false, reason: "Carte non possédée." };
  return { ok: true };
}

const AB_VALUE: Record<string, number> = {
  buteur: 0.6, mur: 2, meneur: 1.5, capitaine: 2, showman: 1.6, multisport: 0.8, legende: 4, coupbas: 0.8, ko: 5, soumission: 9,
  pressing: 2, recrue: 3, remontada: 0.5, relais: 1.5, coach: 3, clutch: 0.7, icone: 10,
};

/** Rough strength of a card on an unknown terrain. */
export function cardValue(c: Card): number {
  const ps = effectiveStats(c).map(pw);
  const base = 0.6 * (ps.reduce((a, b) => a + b, 0) / 4) + 0.4 * Math.max(...ps);
  const ab = c.ab ? (c.ab.k === "icone" ? base : AB_VALUE[c.ab.k] * c.ab.v) : 0;
  return base + ab;
}

/** Target number of cards per energy cost (sums to 12). */
export const CURVE: Record<number, number> = { 1: 2, 2: 3, 3: 3, 4: 2, 5: 2 };

/** Best 12 cards following the cost curve; missing costs are filled by the best remaining cards. */
export function autoDeck(cards: Card[], curve = CURVE): number[] {
  const sorted = [...cards].sort((a, b) => cardValue(b) - cardValue(a));
  const deck: Card[] = [];
  for (const [cost, n] of Object.entries(curve)) deck.push(...sorted.filter((c) => c.cost === +cost).slice(0, n));
  for (const c of sorted) {
    if (deck.length >= DECK_SIZE) break;
    if (!deck.includes(c)) deck.push(c);
  }
  return deck.slice(0, DECK_SIZE).map((c) => c.id);
}

export const ownedCards = (save: Save, cat: Catalog) => Object.keys(save.owned).map((id) => cat.byId.get(+id)!).filter(Boolean);
