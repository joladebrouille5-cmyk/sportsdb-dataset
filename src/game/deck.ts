import { DECK_SIZE } from "./constants";
import type { Card, Catalog, Save } from "./types";
import { axisBonus, notePower } from "./match";
import type { AbKind } from "./abilities";

export function validateDeck(ids: number[], save: Save, cat: Catalog): { ok: boolean; reason?: string } {
  if (ids.length !== DECK_SIZE) return { ok: false, reason: `Il faut exactement ${DECK_SIZE} cartes (${ids.length}).` };
  if (new Set(ids).size !== ids.length) return { ok: false, reason: "Une carte ne peut être mise qu'une fois." };
  if (ids.some((id) => !cat.byId.has(id) || !save.owned[id])) return { ok: false, reason: "Carte non possédée." };
  return { ok: true };
}

/** Rough number of extra points an ability is worth over a game, per point of value. */
const AB_VALUE: Record<AbKind, number> = {
  regulier: 0.5, endurant: 1, sprinteur: 0.6, mur: 1.5, meneur: 1.2, capitaine: 0.8, clutch: 0.5, ballondor: 5, legende: 1,
};

/** Rough strength of a card on an unknown terrain: note power, average axis bonus, ability. */
export function cardValue(c: Card): number {
  const axes = (["VIT", "TEC", "PUI"] as const).map((k) => axisBonus(c, k));
  const axis = (0.65 * axes.reduce((a, b) => a + b, 0)) / 3; // ~2/3 of the terrains are typed
  const ab = c.ab ? AB_VALUE[c.ab.k] * c.ab.v + (c.ab.k === "legende" ? 3 * (c.ab.w ?? 0) : 0) : 0;
  return notePower(c) + axis + ab;
}

/** Target number of cards per energy cost (sums to 12). */
export const CURVE: Record<number, number> = { 1: 2, 2: 3, 3: 3, 4: 2, 5: 1, 6: 1 };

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
