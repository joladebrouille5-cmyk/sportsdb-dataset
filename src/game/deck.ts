import { DECK_SIZE } from "./constants";
import type { Card, Catalog, Save } from "./types";
import { axisBonus } from "./match";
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
  return c.note + axis + ab;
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

/**
 * Fill a deck in progress up to 12 cards without touching the cards already chosen: first the costs where the deck is
 * below the target curve, best cards first, then the best remaining cards.
 */
export function completeDeck(deck: number[], cards: Card[], curve = CURVE): number[] {
  const out = [...deck];
  const inDeck = new Set(deck);
  const byCost = (k: number) => out.filter((id) => cards.find((c) => c.id === id)?.cost === k).length;
  const sorted = cards.filter((c) => !inDeck.has(c.id)).sort((a, b) => cardValue(b) - cardValue(a));
  for (const [cost, n] of Object.entries(curve)) {
    const need = n - byCost(+cost);
    for (const c of sorted.filter((c) => c.cost === +cost).slice(0, Math.max(0, need))) {
      if (out.length >= DECK_SIZE) break;
      out.push(c.id);
      inDeck.add(c.id);
    }
  }
  for (const c of sorted) {
    if (out.length >= DECK_SIZE) break;
    if (!inDeck.has(c.id)) (out.push(c.id), inDeck.add(c.id));
  }
  return out.slice(0, DECK_SIZE);
}

export interface DeckAdvice {
  level: "warn" | "tip";
  text: string;
}

/**
 * What a player should know about a deck before a match: too few cheap cards to open the match, too expensive on
 * average for the energy of 6 turns, too many 6-cost cards for the places.
 */
export function deckAdvice(cards: Card[], pool: Card[] = []): DeckAdvice[] {
  if (!cards.length) return [];
  const out: DeckAdvice[] = [];
  const ids = new Set(cards.map((c) => c.id));
  const strongLeft = pool.filter((c) => c.cost >= 4 && !ids.has(c.id)).length;
  const cheap = cards.filter((c) => c.cost <= 2).length;
  const six = cards.filter((c) => c.cost === 6).length;
  const avg = cards.reduce((a, c) => a + c.cost, 0) / cards.length;
  if (cards.length >= 6 && cheap < 3)
    out.push({ level: "warn", text: `Seulement ${cheap} carte${cheap > 1 ? "s" : ""} à 1 ou 2 énergie : tu risques de ne rien poser aux tours 1 et 2.` });
  if (avg > 3.8) out.push({ level: "warn", text: `Coût moyen ${avg.toFixed(1).replace(".", ",")} : avec environ 21 énergie par match, tu poseras peu de cartes.` });
  if (cards.length === DECK_SIZE && cards.every((c) => c.cost <= 3) && strongLeft > 0)
    out.push({ level: "warn", text: "Aucune carte à 4 énergie ou plus : avec environ 6 places par match, des cartes plus chères rapportent plus de puissance par place." });
  if (six > 2) out.push({ level: "warn", text: `${six} cartes à 6 énergie : en général une seule se joue par match, au tour 6.` });
  if (!out.length && cards.length === DECK_SIZE && cards.some((c) => c.cost >= 4))
    out.push({ level: "tip", text: "Courbe équilibrée : tu as de quoi jouer à chaque tour." });
  return out;
}
