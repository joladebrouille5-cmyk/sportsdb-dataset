/**
 * The mercato of the day: six players to sign at a fixed price, the first one for the weakest place of the eleven. Drawn
 * once a day and kept in the save, so that nothing bought in between changes it. Pure functions.
 */
import { fit, FORMATIONS } from "../club/formations";
import type { Squad } from "../club/squad";
import { hashSeed, makeRng, type Rng } from "../core/rng";
import type { Save } from "../core/save";
import { dayKey } from "../core/time";
import type { Card, Catalog } from "../data/types";
import { quickSellValue } from "./wallet";

export interface MercatoOffer { cardId: string; price: number; sold: boolean }
export interface MercatoState { day: string; offers: MercatoOffer[] }

export const OFFERS = 6;
/** A player costs three times what he sells for. */
const MARKUP = 3;
/** One day in five, the best offer is an Élite. */
const ELITE_DAYS = 0.2;
/** How far above the player in place a reinforcement is looked for first, in points of rating. */
const STEP = 8;

/** The place of the eleven whose player is worth the least there; an empty one is worth nothing. */
export function weakestSlot(squad: Squad, cat: Catalog): number {
  const worth = FORMATIONS[squad.formation].map((slot, i) => {
    const card = cat.byId.get(squad.xi[i] ?? "");
    return card ? card.note * fit(card, slot.pos) : 0;
  });
  return worth.indexOf(Math.min(...worth));
}

/** A player for the weakest place, better than who holds it: not far above while there is one, an Élite last. */
function reinforcement(save: Save, cat: Catalog, taken: Set<string>, rng: Rng): Card | undefined {
  const squad = save.squads.foot;
  const i = weakestSlot(squad, cat);
  const slot = FORMATIONS[squad.formation][i]!;
  const holder = cat.byId.get(squad.xi[i] ?? "");
  const held = holder ? holder.note * fit(holder, slot.pos) : 0;
  const better = (cat.byPos.get(slot.pos) ?? []).filter((c) => c.note > held && c.rarity > 0 && !taken.has(c.id));
  const near = better.filter((c) => c.rarity < 3 && c.note <= Math.max(held, 65) + STEP);
  const under = better.filter((c) => c.rarity < 3);
  const pool = near.length > 0 ? near : under.length > 0 ? under : better;
  return pool.length > 0 ? rng.pick(pool) : undefined;
}

/** The same day and the same save give the same offers. */
export function dailyMercato(day: string, cat: Catalog, save: Save): MercatoState {
  const rng = makeRng(hashSeed("mercato", save.createdAt, day));
  // Nothing the club has, or is about to open.
  const taken = new Set([...Object.keys(save.owned), ...save.pending.flatMap((p) => p.cards)]);
  const picked: Card[] = [];
  const add = (card: Card | undefined) => {
    if (!card) return;
    picked.push(card);
    taken.add(card.id);
  };
  const free = (rarity: 1 | 2 | 3) => {
    const pool = (cat.byRarity.get(rarity) ?? []).filter((c) => !taken.has(c.id));
    return pool.length > 0 ? rng.pick(pool) : undefined;
  };
  const elite = rng.next() < ELITE_DAYS;
  add(reinforcement(save, cat, taken, rng));
  // An Élite reinforcement is the day's best offer already.
  add(free(elite && picked[0]?.rarity !== 3 ? 3 : 2));
  for (const rarity of [2, 2, 1, 1] as const) add(free(rarity));
  return { day, offers: picked.slice(0, OFFERS).map((c) => ({ cardId: c.id, price: MARKUP * quickSellValue(c), sold: false })) };
}

/** New offers for a new day; an earlier date than theirs changes nothing. A club without players has none yet. */
export function renewMercato(save: Save, cat: Catalog, now: Date): Save {
  if (!save.club || Object.keys(save.owned).length === 0) return save;
  const day = dayKey(now);
  if (save.mercato && day <= save.mercato.day) return save;
  return { ...save, mercato: dailyMercato(day, cat, save) };
}

export type OfferState = "libre" | "recrute" | "au_club";

/** `au_club`: the card came another way since the offers were drawn. */
export function offerState(save: Save, offer: MercatoOffer): OfferState {
  if (offer.sold) return "recrute";
  return Object.hasOwn(save.owned, offer.cardId) ? "au_club" : "libre";
}

/** Signs the player of an offer. Without the coins, or for an offer no longer free, nothing changes. */
export function buyOffer(save: Save, index: number, cat: Catalog, now: number): Save {
  const offer = save.mercato?.offers[index];
  if (!save.mercato || !offer || offerState(save, offer) !== "libre" || save.coins < offer.price) return save;
  if (!cat.byId.has(offer.cardId)) return save;
  return {
    ...save,
    coins: save.coins - offer.price,
    owned: { ...save.owned, [offer.cardId]: { at: now, seen: false } },
    mercato: { ...save.mercato, offers: save.mercato.offers.map((o) => (o === offer ? { ...o, sold: true } : o)) },
  };
}
