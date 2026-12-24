/**
 * The packs: what they hold, the draws, and their life from the purchase to the reveal.
 * A pack is paid and kept in `save.pending` before it is shown: closing the app during the opening
 * loses nothing, and its cards are given once only, by `revealPack`.
 * Every function is pure: it returns the very same save when nothing changes.
 */
import { FORMATIONS } from "../club/formations";
import { hashSeed, makeRng, type Rng } from "../core/rng";
import type { Save } from "../core/save";
import { dayKey } from "../core/time";
import type { Card, Catalog, FootPos, Rarity } from "../data/types";
import { quickSellValue } from "./wallet";

export type PackId = "gratuit" | "classique" | "sport" | "elite" | "bienvenue";

export interface PackDef {
  id: PackId;
  name: string;
  price: number;
  size: number;
  /** Bronze, Argent, Or, Élite: the chances of each card. */
  odds: [number, number, number, number];
  /** At least `count` cards of this rarity or better. */
  min: { rarity: Rarity; count: number } | null;
}

export const PACKS: Record<PackId, PackDef> = {
  gratuit: { id: "gratuit", name: "Pack du jour", price: 0, size: 3, odds: [0.7, 0.25, 0.045, 0.005], min: null },
  classique: {
    id: "classique", name: "Pack Classique", price: 1000, size: 5, odds: [0.6, 0.3, 0.09, 0.01],
    min: { rarity: 2, count: 1 },
  },
  // Named after its sport: football is the only one for now.
  sport: {
    id: "sport", name: "Pack Foot", price: 2500, size: 6, odds: [0.55, 0.3, 0.13, 0.02],
    min: { rarity: 2, count: 2 },
  },
  elite: {
    id: "elite", name: "Pack Élite", price: 7500, size: 5, odds: [0.2, 0.4, 0.32, 0.08],
    min: { rarity: 3, count: 1 },
  },
  // Drawn by `rollWelcome`, not from these odds: Bronze and Argent, and 1 Or.
  bienvenue: {
    id: "bienvenue", name: "Pack de bienvenue", price: 0, size: 16, odds: [0.5, 0.5, 0, 0],
    min: { rarity: 2, count: 1 },
  },
};

export interface PendingPack {
  id: string;
  pack: PackId;
  cards: string[];
  /** The id of the best card: rarity, then note. */
  best: string;
  at: number;
}

/** One Classique in this many, at the latest, holds an Élite. */
export const PITY = 15;
/** How many Classiques at most until one holds an Élite, that one included, after `pity` without. */
export const classiquesToElite = (pity: number): number => Math.max(1, PITY - pity);
const RARITIES: Rarity[] = [0, 1, 2, 3];

/** Lowest rarity, then lowest note, first. */
const worstFirst = (a: Card, b: Card): number => a.rarity - b.rarity || a.note - b.note;

/** Any card of the list not yet in the pack, with equal chances. */
function pickFree(rng: Rng, list: Card[], taken: Set<string>): Card | undefined {
  if (!list.some((c) => !taken.has(c.id))) return undefined;
  let card = rng.pick(list);
  while (taken.has(card.id)) card = rng.pick(list);
  return card;
}

/** A card from the first of these lists that still has one. */
function pickFirst(rng: Rng, lists: Card[][], taken: Set<string>): Card | undefined {
  for (const list of lists) {
    const card = pickFree(rng, list, taken);
    if (card) return card;
  }
  return undefined;
}

const ofRarity = (cat: Catalog, rarities: Rarity[]): Card[][] => rarities.map((r) => cat.byRarity.get(r) ?? []);

/**
 * Makes the pack hold `count` cards of `rarity` or better: cards of that rarity (or, if the catalogue has
 * none left, of a better one) take the places of the worst ones.
 */
function guarantee(cards: Card[], rarity: Rarity, count: number, rng: Rng, cat: Catalog): void {
  const lists = ofRarity(cat, RARITIES.filter((r) => r >= rarity));
  const taken = new Set(cards.map((c) => c.id));
  while (cards.filter((c) => c.rarity >= rarity).length < count) {
    const card = pickFirst(rng, lists, taken);
    if (!card) return;
    let worst = 0;
    for (let i = 1; i < cards.length; i++) if (worstFirst(cards[i]!, cards[worst]!) < 0) worst = i;
    taken.add(card.id);
    cards[worst] = card;
  }
}

/**
 * Draws a pack: never the same card twice. `pity` is the number of Classiques in a row without an Élite;
 * only a Classique reads and changes it.
 */
export function rollPack(def: PackDef, rng: Rng, cat: Catalog, pity: number): { cards: string[]; pity: number } {
  if (def.id === "bienvenue") return { cards: rollWelcome(rng, cat), pity };
  const cards: Card[] = [];
  const taken = new Set<string>();
  while (cards.length < def.size) {
    const drawn = rng.weighted(RARITIES, (r) => def.odds[r]);
    // A rarity the catalogue has run out of gives way to the next one down, then up.
    const order = [...RARITIES.slice(0, drawn + 1).reverse(), ...RARITIES.slice(drawn + 1)];
    const card = pickFirst(rng, ofRarity(cat, order), taken);
    if (!card) break;
    taken.add(card.id);
    cards.push(card);
  }
  if (def.min) guarantee(cards, def.min.rarity, def.min.count, rng, cat);
  let next = pity;
  if (def.id === "classique" && cards.length > 0) {
    if (pity + 1 >= PITY) guarantee(cards, 3, 1, rng, cat);
    next = cards.some((c) => c.rarity === 3) ? 0 : pity + 1;
  }
  return { cards: cards.map((c) => c.id), pity: next };
}

/** The substitutes of the welcome pack: with the 4-3-3, 2 goalkeepers, 6 defenders, 5 midfielders, 3 forwards. */
const WELCOME_BENCH: FootPos[][] = [
  ["G"], ["DD", "DC", "DG"], ["DD", "DC", "DG"], ["MDC", "MC", "MOC"], ["MDC", "MC", "MOC"],
];

/**
 * The first 16 cards: the eleven of a 4-3-3 in the order of its slots, each at their own position, then
 * 5 substitutes. Bronze and Argent, but for one Or among the outfield starters.
 */
export function rollWelcome(rng: Rng, cat: Catalog): string[] {
  const places = [...FORMATIONS["4-3-3"].map((s) => [s.pos]), ...WELCOME_BENCH];
  const gold = rng.int(1, 10);
  const taken = new Set<string>();
  return places.flatMap((positions, i) => {
    const pool = positions.flatMap((p) => cat.byPos.get(p) ?? []);
    const wanted = pool.filter((c) => (i === gold ? c.rarity === 2 : c.rarity <= 1));
    // A thin catalogue gives what it has at the position.
    const card = pickFirst(rng, [wanted, pool], taken);
    if (!card) return [];
    taken.add(card.id);
    return [card.id];
  });
}

/** The draw of the next pack: the same save draws the same cards, so reloading the app changes nothing. */
export function packRng(save: Save): Rng {
  return makeRng(hashSeed("pack", save.createdAt, save.economy.opened));
}

const bestOf = (ids: string[], cat: Catalog): string =>
  ids.reduce((best, id) => (worstFirst(cat.byId.get(id)!, cat.byId.get(best)!) > 0 ? id : best));

/** Draws a pack and keeps it pending; the save it was given when the catalogue has nothing to give. */
function addPack(s: Save, def: PackDef, rng: Rng, cat: Catalog, at: number): Save {
  const { cards, pity } = rollPack(def, rng, cat, s.economy.pity);
  if (cards.length === 0) return s;
  const opened = s.economy.opened + 1;
  const pack: PendingPack = { id: `${def.id}-${opened}`, pack: def.id, cards, best: bestOf(cards, cat), at };
  return {
    ...s,
    coins: s.coins - def.price,
    economy: { ...s.economy, pity, opened },
    pending: [...s.pending, pack],
  };
}

/** A pack won, not bought: it waits with the others to be opened. */
export function givePack(s: Save, pack: PackId, rng: Rng, cat: Catalog, now: number): Save {
  return addPack(s, { ...PACKS[pack], price: 0 }, rng, cat, now);
}

/** The welcome pack is given once per club: to a player who has had no pack, has no card and none waiting. */
export const welcomed = (s: Save): boolean =>
  s.economy.opened > 0 || Object.keys(s.owned).length > 0 || s.pending.some((p) => p.pack === "bienvenue");

/** Buys a pack. The free pack of the day is claimed, not bought. */
export function buyPack(s: Save, pack: PackId, rng: Rng, cat: Catalog, now: number): Save {
  const def = PACKS[pack];
  if (pack === "gratuit" || s.coins < def.price) return s;
  if (pack === "bienvenue" && welcomed(s)) return s;
  return addPack(s, def, rng, cat, now);
}

/** Whether the free pack of the day is there. A day at or before the last one claimed: the clock was set back. */
export function freePackReady(freePackDay: string | null, now: Date): boolean {
  if (Number.isNaN(now.getTime())) return false;
  return freePackDay === null || dayKey(now) > freePackDay;
}

/** One free pack a day. */
export function claimFreePack(s: Save, rng: Rng, cat: Catalog, now: Date): Save {
  if (!freePackReady(s.economy.freePackDay, now)) return s;
  const next = addPack(s, PACKS.gratuit, rng, cat, now.getTime());
  return next === s ? s : { ...next, economy: { ...next.economy, freePackDay: dayKey(now) } };
}

/**
 * Gives the cards of a pending pack and removes it. A card already owned is sold at once: `duplicates`
 * lists them and `coins` is what they paid. An unknown id, or one already revealed, changes nothing.
 */
export function revealPack(s: Save, pendingId: string, cat: Catalog): { save: Save; duplicates: string[]; coins: number } {
  const pack = s.pending.find((p) => p.id === pendingId);
  if (!pack) return { save: s, duplicates: [], coins: 0 };
  const owned = { ...s.owned };
  const duplicates: string[] = [];
  let coins = 0;
  for (const id of pack.cards) {
    const card = cat.byId.get(id);
    if (!card) continue;
    if (Object.hasOwn(owned, id)) {
      duplicates.push(id);
      coins += quickSellValue(card);
    } else {
      owned[id] = { at: pack.at, seen: false };
    }
  }
  const save = { ...s, coins: s.coins + coins, owned, pending: s.pending.filter((p) => p !== pack) };
  return { save, duplicates, coins };
}

/** Removes the cards gone from the catalogue from the pending packs, and the packs left without any. */
export function prunePending(pending: PendingPack[], cat: Catalog): PendingPack[] {
  if (pending.every((p) => p.cards.every((id) => cat.byId.has(id)))) return pending;
  return pending.flatMap((p) => {
    const cards = p.cards.filter((id) => cat.byId.has(id));
    if (cards.length === 0) return [];
    if (cards.length === p.cards.length) return [p];
    return [{ ...p, cards, best: cards.includes(p.best) ? p.best : bestOf(cards, cat) }];
  });
}
