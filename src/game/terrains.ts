import type { Sport, StatIndex } from "./types";

export type Fx =
  | { k: "stat"; s: StatIndex; min?: number; max?: number; d: number }
  | { k: "cost"; min: number; max: number; d: number }
  | { k: "rarity"; min: number; max: number; d: number }
  | { k: "first"; d: number }
  | { k: "lateTurn"; min: number; d: number }
  | { k: "double"; turn: number }
  | { k: "eachTurn"; d: number; except?: [StatIndex, number] }
  | { k: "onlyBest" }
  | { k: "noAbility" }
  | { k: "club"; m: number }
  | { k: "nat"; m: number }
  | { k: "perSport"; d: number };

export interface Terrain {
  id: string;
  name: string;
  sport?: Sport;
  /** Stat that gives the power here; 4 = the card's best stat. */
  stat: StatIndex | 4;
  text: string;
  slots?: number;
  noPlayAfter?: number;
  fx: Fx[];
}

export const TERRAINS: Terrain[] = [
  // Football
  { id: "pluie", name: "Stade sous la pluie", sport: "foot", stat: 0, text: "Les cartes à VIT ≥ 85 perdent 3.", fx: [{ k: "stat", s: 0, min: 85, d: -3 }] },
  { id: "plein", name: "Stade plein à craquer", sport: "foot", stat: 4, text: "La 1ʳᵉ carte posée ici par chaque camp gagne +3.", fx: [{ k: "first", d: 3 }] },
  { id: "synth", name: "Pelouse synthétique", sport: "foot", stat: 2, text: "Les cartes à 1 ou 2 énergie gagnent +2.", fx: [{ k: "cost", min: 1, max: 2, d: 2 }] },
  { id: "tab", name: "Séance de tirs au but", sport: "foot", stat: 2, text: "Seule ta carte la plus forte compte.", fx: [{ k: "onlyBest" }] },
  // Basket
  { id: "parquet", name: "Parquet légendaire", sport: "basket", stat: 2, text: "La 1ʳᵉ carte posée ici par chaque camp gagne +4.", fx: [{ k: "first", d: 4 }] },
  { id: "playground", name: "Playground", sport: "basket", stat: 0, text: "Les cartes à 1 énergie gagnent +3.", fx: [{ k: "cost", min: 1, max: 1, d: 3 }] },
  { id: "buzzer", name: "Buzzer", sport: "basket", stat: 4, text: "Les cartes posées au tour 6 gagnent +4.", fx: [{ k: "lateTurn", min: 6, d: 4 }] },
  { id: "panier", name: "Sous le panier", sport: "basket", stat: 3, text: "3 places par camp seulement.", slots: 3, fx: [] },
  // MMA
  { id: "octogone", name: "Octogone", sport: "mma", stat: 3, text: "2 places par camp seulement.", slots: 2, fx: [] },
  { id: "titre", name: "Cage du titre", sport: "mma", stat: 1, text: "Les cartes à END ≥ 80 gagnent +3.", fx: [{ k: "stat", s: 1, min: 80, d: 3 }] },
  { id: "salle", name: "Salle d'entraînement", sport: "mma", stat: 1, text: "Chaque carte gagne +1 à la fin de chaque tour.", fx: [{ k: "eachTurn", d: 1 }] },
  { id: "pesee", name: "Pesée officielle", sport: "mma", stat: 0, text: "Les cartes à 5 énergie perdent 2.", fx: [{ k: "cost", min: 5, max: 5, d: -2 }] },
  // Catch
  { id: "mainevent", name: "Ring du main event", sport: "catch", stat: 4, text: "Les cartes à 5 énergie gagnent +4.", fx: [{ k: "cost", min: 5, max: 5, d: 4 }] },
  { id: "sansregles", name: "Match sans règles", sport: "catch", stat: 3, text: "Les capacités ne s'appliquent pas ici.", fx: [{ k: "noAbility" }] },
  { id: "pyro", name: "Entrée pyrotechnique", sport: "catch", stat: 2, text: "Les cartes Rares et plus gagnent +3.", fx: [{ k: "rarity", min: 2, max: 4, d: 3 }] },
  // Neutral
  { id: "derby", name: "Derby", stat: 4, text: "Le bonus de club est doublé ici.", fx: [{ k: "club", m: 2 }] },
  { id: "altitude", name: "Altitude", stat: 1, text: "Les cartes perdent 1 à chaque tour, sauf END ≥ 80.", fx: [{ k: "eachTurn", d: -1, except: [1, 80] }] },
  { id: "vestiaire", name: "Vestiaire", stat: 4, text: "On ne peut plus y jouer après le tour 4.", noPlayAfter: 4, fx: [] },
  { id: "finale", name: "Finale", stat: 4, text: "Les cartes posées au tour 6 comptent double.", fx: [{ k: "double", turn: 6 }] },
  { id: "inter", name: "Tournoi international", stat: 4, text: "Le bonus de nationalité est triplé ici.", fx: [{ k: "nat", m: 3 }] },
  { id: "formation", name: "Centre de formation", stat: 2, text: "Les Communes gagnent +3.", fx: [{ k: "rarity", min: 0, max: 0, d: 3 }] },
  { id: "choc", name: "Choc des sports", stat: 4, text: "Chaque carte gagne +1 par autre sport de son camp ici.", fx: [{ k: "perSport", d: 1 }] },
  { id: "vague", name: "Terrain vague", stat: 0, text: "Aucune règle.", fx: [] },
];

export const TERRAIN_BY_ID = new Map(TERRAINS.map((t) => [t.id, t]));
export const SLOTS = 4;
