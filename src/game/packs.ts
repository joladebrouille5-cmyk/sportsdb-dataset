import { ELITE_MULT, PACK_MIN_RARITY, PACK_RATES, PACK_SIZE, PITY_EPIC, PITY_MYTHIC } from "./constants";
import type { Card, Catalog, PackKind, Rarity, Save, Sport } from "./types";
import type { Rng } from "./rng";

function rollRarity(rng: Rng, kind: PackKind): Rarity {
  const w = PACK_RATES.map((p, r) => (kind === "elite" ? p * ELITE_MULT[r] : p));
  // Élite: extra Épique/Mythique weight is taken from the Communes.
  if (kind === "elite") w[0] -= w.reduce((a, b) => a + b, 0) - 1;
  let x = rng();
  for (let r = 4; r >= 1; r--) {
    if (x < w[r]) return r as Rarity;
    x -= w[r];
  }
  return 0;
}

function drawCard(rng: Rng, cat: Catalog, sport: Sport | "all", rarity: Rarity): Card {
  const b = cat.bucket[sport];
  for (let d = 0; d <= 4; d++) {
    for (const r of [rarity - d, rarity + d]) {
      if (r >= 0 && r <= 4 && b[r].length) return b[r][Math.floor(rng() * b[r].length)];
    }
  }
  throw new Error(`no cards for ${sport}`);
}

/** Open one pack: returns the 5 cards and the save with updated pity counters (cards are not added). */
export function openPack(kind: PackKind, save: Save, cat: Catalog, rng: Rng, sport?: Sport): { cards: Card[]; save: Save } {
  const rar: Rarity[] = Array.from({ length: PACK_SIZE }, () => rollRarity(rng, kind));
  const last = PACK_SIZE - 1;
  const max = () => Math.max(...rar);
  if (max() < PACK_MIN_RARITY[kind]) rar[last] = PACK_MIN_RARITY[kind] as Rarity;
  if (save.pityEpic >= PITY_EPIC - 1 && max() < 3) rar[last] = 3;
  if (save.pityMythic >= PITY_MYTHIC - 1 && max() < 4) rar[last] = 4;
  const pool: Sport | "all" = kind === "sport" && sport ? sport : "all";
  const cards = rar.map((r) => drawCard(rng, cat, pool, r));
  const got = Math.max(...cards.map((c) => c.rarity));
  return {
    cards,
    save: { ...save, pityEpic: got >= 3 ? 0 : save.pityEpic + 1, pityMythic: got >= 4 ? 0 : save.pityMythic + 1 },
  };
}
