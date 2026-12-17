import type { Card, Catalog, RawCatalog, Sport } from "./types";

export type * from "./types";

export const RARITY_NAMES = ["Bronze", "Argent", "Or", "Élite"] as const;

export const STAT_LABELS: Record<Sport, [string, string, string]> = {
  foot: ["Attaque", "Création", "Défense"],
  basket: ["Tir", "Jeu", "Défense"],
  tennis: ["Service", "Échange", "Mental"],
  cyclisme: ["Montagne", "Sprint", "Chrono"],
  f1: ["Qualif", "Course", "Gestion des pneus"],
  combat: ["Debout", "Au sol", "Cardio"],
  catch: ["Puissance", "Technique", "Charisme"],
};

/** Note décroissante, puis nom : ordre stable. */
function byNoteThenName(a: Card, b: Card): number {
  return b.note - a.note || a.name.localeCompare(b.name, "fr");
}

function group<K>(cards: Card[], key: (c: Card) => K): Map<K, Card[]> {
  const map = new Map<K, Card[]>();
  for (const c of cards) {
    const k = key(c);
    const list = map.get(k);
    if (list) list.push(c);
    else map.set(k, [c]);
  }
  for (const list of map.values()) list.sort(byNoteThenName);
  return map;
}

export function indexCatalog(raw: RawCatalog): Catalog {
  return {
    ...raw,
    byId: new Map(raw.cards.map((c) => [c.id, c])),
    byClub: group(raw.cards, (c) => c.club),
    byPos: group(raw.cards, (c) => c.pos),
    byRarity: group(raw.cards, (c) => c.rarity),
  };
}

export async function loadCatalog(url = "data/foot.json"): Promise<Catalog> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Catalogue introuvable (erreur HTTP ${res.status})`);
  return indexCatalog((await res.json()) as RawCatalog);
}
