/** What stands on the shelf of the store, and what it says of each pack. Pure functions. */
import type { Save } from "../core/save";
import { msUntilDayAfter } from "../core/time";
import { RARITY_NAMES } from "../data/catalog";
import type { Rarity } from "../data/types";
import { classiquesToElite, freePackReady, PACKS, PITY, type PackDef, type PackId } from "./packs";

/** `key` names a place on the shelf from one visit to the next. */
export type ShelfItem = { key: string; def: PackDef } & (
  | { kind: "waiting"; pendingId: string }
  | { kind: "free"; ready: boolean }
  /** `missing`: the coins the player is short of. */
  | { kind: "sale"; missing: number }
);

const ON_SALE: PackId[] = ["classique", "sport", "elite"];

/** The packs already paid for, then the free one, then those on sale. */
export function shelfOf(save: Save, now: Date): ShelfItem[] {
  return [
    ...save.pending.map((p): ShelfItem => ({ key: p.id, def: PACKS[p.pack], kind: "waiting", pendingId: p.id })),
    { key: "gratuit", def: PACKS.gratuit, kind: "free", ready: freePackReady(save.economy.freePackDay, now) },
    ...ON_SALE.map((id): ShelfItem => {
      const def = PACKS[id];
      return { key: id, def, kind: "sale", missing: Math.max(0, def.price - save.coins) };
    }),
  ];
}

/**
 * The pack in view when the store opens: the one the player comes back from (`kept`) if it still stands there, the free
 * pack of the day, the first one waiting, or the first one on sale.
 */
export function firstInView(items: ShelfItem[], kept: string | null): number {
  const find = (test: (i: ShelfItem) => boolean) => {
    const at = items.findIndex(test);
    return at < 0 ? null : at;
  };
  return (
    find((i) => i.key === kept) ??
    find((i) => i.kind === "free" && i.ready) ??
    find((i) => i.kind === "waiting") ??
    find((i) => i.kind === "sale") ??
    0
  );
}

/**
 * The pack in view on the way back from an opening: `key` is where the player opened it, `pendingId` the pack itself. The
 * same pack if it was left as it was; the one they bought, to buy another; otherwise what comes first.
 */
export function backInView(items: ShelfItem[], { key, pendingId }: { key: string; pendingId: string }): number {
  if (items.some((i) => i.key === pendingId)) return firstInView(items, pendingId);
  return firstInView(items, items.some((i) => i.key === key && i.kind === "sale") ? key : null);
}

const atLeast = ({ rarity, count }: { rarity: Rarity; count: number }) => `au moins ${count} ${RARITY_NAMES[rarity]}`;

/** A day and an hour of daylight saving: past this, the next free pack is not tomorrow's. */
const TOMORROW_MS = 25 * 3_600_000;
const dated = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long" });

/**
 * What a claimed free pack says of the next one: the time left until it comes, or its date when the clock has been set
 * back and it is further than tomorrow.
 */
export function freePackWait(freePackDay: string | null, now: Date): { ms: number } | { date: string } {
  const ms = msUntilDayAfter(freePackDay, now);
  if (ms <= TOMORROW_MS) return { ms };
  const date = dated.format(new Date(now.getTime() + ms));
  return { date: date.replace(/^1 /, "1er ") };
}

/** « 5 cartes, au moins 1 Or » */
export function packContents({ size, min }: PackDef): string {
  return min ? `${size} cartes, ${atLeast(min)}` : `${size} cartes`;
}

const percent = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** The chance of each card, the rarest first. The welcome pack is made up, not drawn: it has none to show. */
export function packRates(def: PackDef): { rarity: Rarity; chance: string }[] {
  if (def.id === "bienvenue") return [];
  return ([3, 2, 1, 0] as const).map((rarity) => ({ rarity, chance: `${percent.format(def.odds[rarity] * 100)} %` }));
}

/** What a pack guarantees over its rates, in sentences. `pity`: Classiques in a row without an Élite. */
export function packWarranty(def: PackDef, pity: number): string[] {
  const out: string[] = [];
  if (def.min) out.push(`${atLeast(def.min).replace("au", "Au")} par pack.`);
  if (def.id === "classique") {
    const left = classiquesToElite(pity);
    out.push(`Un Élite au plus tard au ${PITY}e pack : ${left === 1 ? "c’est le prochain" : `encore ${left} au maximum`}.`);
  }
  return out;
}
