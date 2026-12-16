import { DECK_SIZE, STAT_LABELS, STAT_NAMES } from "./constants";
import type { Card, Catalog, Save, StatKey } from "./types";
import { specialty } from "./match";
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

/**
 * Rough strength of a card on an unknown terrain, plus its ability. About a third of the terrains are played on the
 * note ("★"), the others on one stat (VIT, TEC or PUI); the player chooses where each card goes, so its best stats
 * count more than its weakest one.
 */
export function cardValue(c: Card): number {
  const [a, b] = [c.stats.VIT, c.stats.TEC, c.stats.PUI].sort((x, y) => y - x);
  const typed = (2 * a + b) / 3;
  const ab = c.ab ? AB_VALUE[c.ab.k] * c.ab.v + (c.ab.k === "legende" ? 3 * (c.ab.w ?? 0) : 0) : 0;
  return 0.35 * c.note + 0.65 * typed + ab;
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

/**
 * What a deck is worth by kind of terrain: the average note (terrains "note") and the average VIT, TEC and PUI
 * (terrains of that stat), with how many cards have that stat as their best one.
 */
export interface DeckProfile {
  note: number;
  avg: Record<StatKey, number>;
  best: Record<StatKey, number>;
}
export function deckProfile(cards: Card[]): DeckProfile | null {
  if (!cards.length) return null;
  const mean = (f: (c: Card) => number) => Math.round(cards.reduce((a, c) => a + f(c), 0) / cards.length);
  const avg = { VIT: mean((c) => c.stats.VIT), TEC: mean((c) => c.stats.TEC), PUI: mean((c) => c.stats.PUI) };
  const best = { VIT: 0, TEC: 0, PUI: 0 };
  for (const c of cards) best[specialty(c)]++;
  return { note: mean((c) => c.note), avg, best };
}
/** A full deck this far below its note on a stat plays weak on the terrains of that stat. */
export const WEAK_STAT = 5;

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
  const prof = cards.length === DECK_SIZE ? deckProfile(cards) : null;
  const weak = prof ? STAT_NAMES.filter((k) => prof.avg[k] <= prof.note - WEAK_STAT).sort((a, b) => prof.avg[a] - prof.avg[b])[0] : undefined;
  if (prof && weak)
    out.push({ level: "warn", text: `Deck faible en ${STAT_LABELS[weak]} (${prof.avg[weak]} en moyenne, pour ${prof.note} de note) : sur un terrain ${weak}, tes cartes joueront sous leur note. Ajoute des cartes fortes en ${weak}.` });
  if (!out.length && cards.length === DECK_SIZE && cards.some((c) => c.cost >= 4))
    out.push({ level: "tip", text: "Courbe équilibrée : tu as de quoi jouer à chaque tour." });
  return out;
}
