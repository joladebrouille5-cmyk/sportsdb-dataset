import type { Card } from "./types";

/**
 * Engine side of the abilities written in cards-v2.json. Each card carries {name, text};
 * the name selects the rule and the first number in the text gives its value.
 * All of them are continuous: they are computed live by unitPower/lanePower.
 */
export type AbKind =
  | "regulier"     // +v si posée au tour 1 ou 2
  | "endurant"     // +v au dernier tour
  | "sprinteur"    // +v si c'est ta 1re carte ici
  | "mur"          // les adverses ici ont −v
  | "meneur"       // tes autres cartes ici +v
  | "capitaine"    // tes cartes du même sport ici +v
  | "clutch"       // +v si tu perds ce terrain
  | "ballondor"    // toutes tes cartes +v
  | "legende";     // +v ici, tes autres terrains +w

export interface Ability {
  k: AbKind;
  v: number;
  /** Second value (Légende: bonus on your other terrains). */
  w?: number;
  name: string;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "").replace(/[^a-z]/gi, "").toLowerCase();

const KIND_BY_NAME: Record<string, AbKind> = {
  regulier: "regulier",
  endurant: "endurant",
  sprinteur: "sprinteur",
  mur: "mur",
  intimidation: "mur",
  meneur: "meneur",
  capitaine: "capitaine",
  clutch: "clutch",
  ballondor: "ballondor",
  legende: "legende",
};

/** Maps a card's data ability to its engine rule; undefined for Communes and unknown names. */
export function parseAbility(c: Card): Ability | undefined {
  const a = c.ability;
  if (!a) return undefined;
  const k = KIND_BY_NAME[norm(a.name)];
  if (!k) {
    console.warn(`Capacité inconnue « ${a.name} » (carte ${c.id}) : ignorée en match.`);
    return undefined;
  }
  // The value is the first number ("+1 si posée au tour 1 ou 2" → 1); Légende's second one is "+1" on other terrains.
  const nums = (a.text.match(/\d+/g) ?? []).map(Number);
  const v = nums[0] ?? 1;
  return k === "legende" ? { k, v, w: nums[1] ?? 1, name: a.name } : { k, v, name: a.name };
}

export const abilityText = (c: Card): string => c.ability?.text ?? "";
