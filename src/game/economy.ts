import { CRAFT_COST, DUST_VALUE, PACK_PRICE, REWARD_OTHER, REWARD_WIN, STARTER_CARDS, STARTER_PACKS } from "./constants";
import type { Catalog, Level, PackKind, Save, Sport } from "./types";
import type { Rng } from "./rng";
import { autoTeam } from "./team";

export function newSave(cat: Catalog, rng: Rng): Save {
  for (;;) {
    const owned: Record<number, number> = {};
    const pool = [...cat.bucket.all[0], ...cat.bucket.all[1]];
    const sports = new Set<string>();
    while (Object.keys(owned).length < STARTER_CARDS) {
      const c = pool[Math.floor(rng() * pool.length)];
      // 2 Peu communs max, and try to cover every sport
      const pcs = Object.keys(owned).filter((id) => cat.byId.get(+id)!.rarity === 1).length;
      if (c.rarity === 1 && pcs >= 2) continue;
      if (Object.keys(owned).length < 4 && sports.has(c.sport)) continue;
      sports.add(c.sport);
      owned[c.id] = 1;
    }
    const save: Save = {
      v: 1, coins: 0, dust: 0, owned, unopened: Array.from({ length: STARTER_PACKS }, () => ({ kind: "standard" as const })),
      pityEpic: 0, pityMythic: 0, lastDaily: "", team: [], wins: 0, losses: 0,
    };
    const team = autoTeam(save, cat);
    if (team) return { ...save, team };
  }
}

export function loadSave(raw: string | null, cat: Catalog, rng: Rng): Save {
  try {
    const s = JSON.parse(raw ?? "");
    const ok =
      s && s.v === 1 && typeof s.coins === "number" && typeof s.dust === "number" && s.owned && typeof s.owned === "object" &&
      Array.isArray(s.unopened) && Array.isArray(s.team) && typeof s.pityEpic === "number" && typeof s.pityMythic === "number" &&
      Object.keys(s.owned).length > 0 && Object.keys(s.owned).every((id) => cat.byId.has(Number(id)));
    if (ok) return { wins: 0, losses: 0, lastDaily: "", ...s } as Save;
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
