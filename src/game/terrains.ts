import type { Sport, StatKey } from "./types";

export type Fx =
  | { k: "stat"; s: StatKey; min?: number; max?: number; d: number }
  | { k: "cost"; min: number; max: number; d: number }
  | { k: "rarity"; min: number; max: number; d: number }
  | { k: "first"; d: number }
  | { k: "lateTurn"; min: number; d: number }
  | { k: "double"; turn: number }
  | { k: "eachTurn"; d: number; except?: [StatKey, number] }
  | { k: "onlyBest" }
  | { k: "noAbility" }
  | { k: "club"; m: number }
  | { k: "nat"; m: number }
  | { k: "perSport"; d: number };

export interface Terrain {
  id: string;
  name: string;
  sport?: Sport;
  /** Axis of the terrain: on VIT/TEC/PUI every card plays with that stat instead of its note; "★" = with its note. */
  stat: StatKey | "★";
  /** Full rule. */
  text: string;
  /** The rule in 6 words max, for the match screen. */
  short: string;
  /** Places per side (default SLOTS). */
  slots?: number;
  noPlayAfter?: number;
  fx: Fx[];
}

export const TERRAINS: Terrain[] = [
  // Football
  { id: "pluie", name: "Stade sous la pluie", sport: "foot", stat: "VIT", text: "Les cartes à VIT ≥ 85 perdent 3.", short: "VIT ≥ 85 : −3", fx: [{ k: "stat", s: "VIT", min: 85, d: -3 }] },
  { id: "plein", name: "Stade plein à craquer", sport: "foot", stat: "★", text: "La 1ʳᵉ carte posée ici par chaque camp gagne +3.", short: "1ʳᵉ carte de chaque camp : +3", slots: 3, fx: [{ k: "first", d: 3 }] },
  { id: "synth", name: "Pelouse synthétique", sport: "foot", stat: "TEC", text: "Les cartes à 1 ou 2 énergie gagnent +2.", short: "Coût 1-2 : +2", fx: [{ k: "cost", min: 1, max: 2, d: 2 }] },
  { id: "tab", name: "Séance de tirs au but", sport: "foot", stat: "TEC", text: "Seule ta carte la plus forte compte.", short: "Seule ta meilleure carte compte", fx: [{ k: "onlyBest" }] },
  // Basket
  { id: "parquet", name: "Parquet légendaire", sport: "basket", stat: "TEC", text: "La 1ʳᵉ carte posée ici par chaque camp gagne +4.", short: "1ʳᵉ carte de chaque camp : +4", slots: 3, fx: [{ k: "first", d: 4 }] },
  { id: "playground", name: "Playground", sport: "basket", stat: "VIT", text: "Les cartes à 1 énergie gagnent +3.", short: "Coût 1 : +3", fx: [{ k: "cost", min: 1, max: 1, d: 3 }] },
  { id: "buzzer", name: "Buzzer", sport: "basket", stat: "★", text: "Les cartes posées au tour 6 gagnent +4.", short: "Posées au tour 6 : +4", fx: [{ k: "lateTurn", min: 6, d: 4 }] },
  { id: "panier", name: "Sous le panier", sport: "basket", stat: "PUI", text: "3 places par camp au lieu de 2.", short: "3 places par camp", slots: 3, fx: [] },
  // MMA
  { id: "octogone", name: "Octogone", sport: "mma", stat: "PUI", text: "Une seule place par camp : un seul combattant.", short: "1 place par camp", slots: 1, fx: [] },
  { id: "titre", name: "Cage du titre", sport: "mma", stat: "PUI", text: "Les cartes à PUI ≥ 80 gagnent +3.", short: "PUI ≥ 80 : +3", fx: [{ k: "stat", s: "PUI", min: 80, d: 3 }] },
  { id: "salle", name: "Salle d'entraînement", sport: "mma", stat: "TEC", text: "Chaque carte gagne +1 à la fin de chaque tour.", short: "+1 par carte chaque tour", fx: [{ k: "eachTurn", d: 1 }] },
  { id: "pesee", name: "Pesée officielle", sport: "mma", stat: "VIT", text: "Les cartes à 5 énergie ou plus perdent 2.", short: "Coût 5+ : −2", fx: [{ k: "cost", min: 5, max: 6, d: -2 }] },
  // Catch
  { id: "mainevent", name: "Ring du main event", sport: "catch", stat: "★", text: "Les cartes à 5 énergie ou plus gagnent +4.", short: "Coût 5+ : +4", slots: 3, fx: [{ k: "cost", min: 5, max: 6, d: 4 }] },
  { id: "sansregles", name: "Match sans règles", sport: "catch", stat: "PUI", text: "Les capacités ne s'appliquent pas ici.", short: "Capacités désactivées", fx: [{ k: "noAbility" }] },
  { id: "pyro", name: "Entrée pyrotechnique", sport: "catch", stat: "TEC", text: "Les cartes Rares et plus gagnent +3.", short: "Rares et plus : +3", fx: [{ k: "rarity", min: 2, max: 4, d: 3 }] },
  // Neutral
  { id: "derby", name: "Derby", stat: "★", text: "Le bonus de club est doublé ici.", short: "Bonus de club doublé", fx: [{ k: "club", m: 2 }] },
  { id: "altitude", name: "Altitude", stat: "VIT", text: "Les cartes perdent 1 à chaque tour, sauf VIT ≥ 80.", short: "−1/tour sauf VIT ≥ 80", fx: [{ k: "eachTurn", d: -1, except: ["VIT", 80] }] },
  { id: "vestiaire", name: "Vestiaire", stat: "★", text: "On ne peut plus y jouer après le tour 4.", short: "Fermé après le tour 4", noPlayAfter: 4, fx: [] },
  { id: "finale", name: "Finale", stat: "★", text: "Les cartes posées au tour 6 comptent double.", short: "Posées au tour 6 : ×2", fx: [{ k: "double", turn: 6 }] },
  { id: "inter", name: "Tournoi international", stat: "★", text: "Le bonus de nationalité est triplé ici.", short: "Bonus de nationalité triplé", fx: [{ k: "nat", m: 3 }] },
  { id: "formation", name: "Centre de formation", stat: "TEC", text: "Les Communes gagnent +3.", short: "Communes : +3", fx: [{ k: "rarity", min: 0, max: 0, d: 3 }] },
  { id: "choc", name: "Choc des sports", stat: "★", text: "Chaque carte gagne +1 par autre sport de son camp ici.", short: "+1 par autre sport ici", fx: [{ k: "perSport", d: 1 }] },
  { id: "vague", name: "Terrain vague", stat: "VIT", text: "Aucune règle.", short: "Aucune règle", fx: [] },
];

export const TERRAIN_BY_ID = new Map(TERRAINS.map((t) => [t.id, t]));
/**
 * Places per side on a terrain, unless it says otherwise (4 big venues: 3, Octogone: 1): about 6 per match, fewer than
 * the cards a side can afford, so each place is worth a strong card (docs/simulation-equilibrage.md, v4).
 */
export const SLOTS = 2;

/** Places per side over 3 different terrains: the fewest, the most and the average (for the deck builder). */
export function capacityRange() {
  const s = TERRAINS.map((t) => t.slots ?? SLOTS).sort((a, b) => a - b);
  const avg = (3 * s.reduce((a, b) => a + b, 0)) / s.length;
  return { min: s[0] + s[1] + s[2], max: s[s.length - 1] + s[s.length - 2] + s[s.length - 3], avg: Math.round(avg) };
}
