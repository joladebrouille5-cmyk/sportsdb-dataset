import { CRAFT_COST, DECK_SIZE, DUST_VALUE, PACK_PRICE, REWARD_OTHER, REWARD_WIN, STARTER_CARDS, STARTER_PACKS } from "./constants";
import type { Catalog, Level, PackKind, Save, Sport, UnopenedPack } from "./types";
import type { Rng } from "./rng";
import { autoDeck, ownedCards, validateDeck } from "./deck";
import { validMissions } from "./missions";

export function newSave(cat: Catalog, rng: Rng): Save {
  const owned: Record<number, number> = {};
  const pool = [...cat.bucket.all[0], ...cat.bucket.all[1]];
  const sports = new Set<string>();
  while (Object.keys(owned).length < STARTER_CARDS) {
    const c = pool[Math.floor(rng() * pool.length)];
    if (owned[c.id]) continue;
    // 3 Peu communs max, and cover every sport first
    const pcs = Object.keys(owned).filter((id) => cat.byId.get(+id)!.rarity === 1).length;
    if (c.rarity === 1 && pcs >= 3) continue;
    if (Object.keys(owned).length < 4 && sports.has(c.sport)) continue;
    sports.add(c.sport);
    owned[c.id] = 1;
  }
  const save: Save = {
    v: 1, coins: 0, dust: 0, owned, unopened: Array.from({ length: STARTER_PACKS }, () => ({ kind: "standard" as const })),
    pityEpic: 0, pityMythic: 0, lastDaily: "", deck: [], wins: 0, losses: 0, rebalV2: true, rebalV3: true, newsV4: true, newsV5: true,
  };
  return { ...save, deck: autoDeck(ownedCards(save, cat)) };
}

/** Older saves: at least 12 cards (topped up with Communes) and a valid deck (built automatically). */
export function migrate(s: Save, cat: Catalog, rng: Rng): Save {
  let save = s;
  if (Object.keys(save.owned).length < DECK_SIZE) {
    const owned = { ...save.owned };
    const communes = cat.bucket.all[0];
    while (Object.keys(owned).length < DECK_SIZE) owned[communes[Math.floor(rng() * communes.length)].id] = 1;
    save = { ...save, owned };
  }
  if (!Array.isArray(save.deck) || !validateDeck(save.deck, save, cat).ok) save = { ...save, deck: autoDeck(ownedCards(save, cat)) };
  return save;
}

const PACK_KINDS: readonly string[] = ["standard", "sport", "elite"];
const SPORT_IDS: readonly string[] = ["foot", "basket", "mma", "catch"];
/** A count: a finite number, never negative, whole. */
const count = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);
const flag = (x: unknown) => (typeof x === "boolean" ? x : undefined);

/**
 * What a stored save can be trusted with. Every field is checked, so a save that was half written, edited by hand or
 * written by another version can't crash the app: what is unusable is dropped, the rest is kept.
 * Returns null when nothing playable is left (no known card).
 */
function sanitize(s: Record<string, unknown>, cat: Catalog): Save | null {
  // Cards missing from the catalogue are dropped instead of discarding the whole save.
  const owned: Record<number, number> = {};
  for (const [id, n] of Object.entries(s.owned as Record<string, unknown>))
    if (cat.byId.has(Number(id)) && typeof n === "number" && n > 0) owned[Number(id)] = n;
  if (!Object.keys(owned).length) return null;
  const unopened = (s.unopened as unknown[]).flatMap((p): UnopenedPack[] => {
    const q = p as Partial<UnopenedPack> | null;
    if (!q || !PACK_KINDS.includes(q.kind as string)) return [];
    if (q.kind !== "sport") return [{ kind: q.kind as PackKind }];
    return [SPORT_IDS.includes(q.sport as string) ? { kind: "sport", sport: q.sport } : { kind: "standard" }];
  });
  const save: Save = {
    v: 1,
    coins: count(s.coins),
    dust: count(s.dust),
    owned,
    unopened,
    pityEpic: count(s.pityEpic),
    pityMythic: count(s.pityMythic),
    lastDaily: typeof s.lastDaily === "string" ? s.lastDaily : "",
    deck: Array.isArray(s.deck) ? s.deck.filter((x): x is number => Number.isInteger(x)) : [],
    wins: count(s.wins),
    losses: count(s.losses),
    tuto: flag(s.tuto),
    rebalV2: flag(s.rebalV2),
    rebalV3: flag(s.rebalV3),
    tutoV3: flag(s.tutoV3),
    newsV4: flag(s.newsV4),
    newsV5: flag(s.newsV5),
  };
  if (Array.isArray(s.career)) save.career = s.career.filter((x): x is string => typeof x === "string");
  if (validMissions(s.missions)) save.missions = s.missions;
  return save;
}

export function loadSave(raw: string | null, cat: Catalog, rng: Rng): Save {
  try {
    const s = JSON.parse(raw ?? "");
    const ok =
      s && s.v === 1 && typeof s.coins === "number" && typeof s.dust === "number" && s.owned && typeof s.owned === "object" &&
      Array.isArray(s.unopened) && typeof s.pityEpic === "number" && typeof s.pityMythic === "number";
    const save = ok ? sanitize(s, cat) : null;
    if (save) return migrate(save, cat, rng);
  } catch {
    /* fall through */
  }
  return newSave(cat, rng);
}

export interface AddResult { id: number; isNew: boolean; dust: number }

export function addCards(save: Save, ids: number[], cat: Catalog): { save: Save; results: AddResult[] } {
  const owned = { ...save.owned };
  let dust = save.dust;
  const results = ids.map((id) => {
    if (owned[id]) {
      const d = DUST_VALUE[cat.byId.get(id)!.rarity];
      dust += d;
      return { id, isNew: false, dust: d };
    }
    owned[id] = 1;
    return { id, isNew: true, dust: 0 };
  });
  return { save: { ...save, owned, dust }, results };
}

export function craft(save: Save, id: number, cat: Catalog): Save | null {
  const c = cat.byId.get(id);
  if (!c || save.owned[id]) return null;
  const cost = CRAFT_COST[c.rarity];
  if (save.dust < cost) return null;
  return { ...save, dust: save.dust - cost, owned: { ...save.owned, [id]: 1 } };
}

export function buyPack(save: Save, kind: PackKind, sport?: Sport): Save | null {
  const price = PACK_PRICE[kind];
  if (save.coins < price) return null;
  return { ...save, coins: save.coins - price, unopened: [...save.unopened, kind === "sport" ? { kind, sport } : { kind }] };
}

export const todayLocal = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function claimDaily(save: Save, today: string): Save {
  if (save.lastDaily === today) return save;
  return { ...save, lastDaily: today, unopened: [...save.unopened, { kind: "standard" }] };
}

export const rewardFor = (result: "win" | "loss" | "draw", level: Level) => (result === "win" ? REWARD_WIN[level] : REWARD_OTHER);
