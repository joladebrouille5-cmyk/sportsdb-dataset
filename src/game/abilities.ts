import type { Card, Sport } from "./types";
import { SPORT_NAMES } from "./constants";

/** Ability archetypes. "on" = continuous (computed live), "rev" = À la pose (applied once when revealed). */
export type AbKind =
  | "buteur" | "mur" | "meneur" | "capitaine" | "showman" | "multisport" | "legende"
  | "coupbas" | "ko" | "soumission" | "pressing" | "recrue" | "remontada" | "relais" | "coach" | "clutch" | "icone";

export interface Ability { k: AbKind; v: number; name: string }

export const ONGOING: ReadonlySet<AbKind> = new Set(["buteur", "mur", "meneur", "capitaine", "showman", "multisport", "legende"]);

/** Values for [Rare, Épique, Mythique]. */
const V: Record<AbKind, [number, number, number]> = {
  buteur: [3, 5, 7], mur: [1, 2, 3], meneur: [1, 2, 3], capitaine: [1, 1, 2], showman: [1, 2, 3], multisport: [2, 3, 4],
  legende: [2, 2, 2], coupbas: [3, 5, 6], ko: [1, 1, 1], soumission: [1, 1, 1], pressing: [1, 2, 3], recrue: [1, 2, 2],
  remontada: [4, 6, 8], relais: [2, 3, 4], coach: [1, 2, 2], clutch: [3, 5, 7], icone: [1, 1, 1],
};
const NAME: Record<AbKind, string> = {
  buteur: "Buteur", mur: "Mur", meneur: "Meneur de jeu", capitaine: "Capitaine", showman: "Showman", multisport: "Multisport",
  legende: "Légende", coupbas: "Coup bas", ko: "K.-O.", soumission: "Soumission", pressing: "Pressing", recrue: "Recrue",
  remontada: "Remontada", relais: "Relais", coach: "Coach", clutch: "Clutch", icone: "Icône",
};

const hash = (n: number) => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 13;
  return (Math.imul(x, 1274126177) >>> 0) % 1000;
};
const best = (c: Card) => c.stats.indexOf(Math.max(...c.stats));

function roleKind(c: Card): AbKind {
  const p = c.pos.toLowerCase();
  const epic = c.rarity >= 3;
  switch (c.sport) {
    case "foot":
      if (/gardien|défenseur|latéral/.test(p)) return "mur";
      if (/milieu/.test(p) && !/offensif/.test(p)) return "meneur";
      return "buteur";
    case "basket":
      if (p === "meneur") return "meneur";
      if (/pivot|fort/.test(p)) return "mur";
      if (p === "arrière") return "clutch";
      return "buteur";
    case "mma":
      return [epic ? "ko" : "coupbas", "remontada", "pressing", "relais"][[3, 1, 2, 0][best(c)]] as AbKind;
    case "catch":
      return "showman";
  }
}
const SECONDARY: AbKind[] = ["capitaine", "recrue", "coach", "relais", "remontada", "multisport", "clutch"];
const SIGNATURE: Record<Sport, [AbKind, string]> = {
  foot: ["legende", "Ballon d'or"], basket: ["icone", "Icône"], mma: ["soumission", "Soumission"], catch: ["pressing", "Finisher"],
};

/** Deterministic: the same card always gets the same ability. Communes and Peu communes have none. */
export function assignAbility(c: Card): Ability | undefined {
  if (c.rarity < 2) return undefined;
  const tier = (c.rarity - 2) as 0 | 1 | 2;
  if (c.rarity === 4) {
    const [k, name] = SIGNATURE[c.sport];
    return { k, v: V[k][2], name };
  }
  const h = hash(c.id);
  const k = h < 650 ? roleKind(c) : SECONDARY[h % SECONDARY.length];
  return { k, v: V[k][tier], name: NAME[k] };
}

export function abilityText(c: Card): string {
  const a = c.ab;
  if (!a) return "";
  const v = a.v;
  switch (a.k) {
    case "buteur": return `+${v} si c'est ta seule carte ici.`;
    case "mur": return `Les cartes adverses ici ont −${v}.`;
    case "meneur": return `Tes autres cartes ici ont +${v}.`;
    case "capitaine": return `Tes autres cartes ${SPORT_NAMES[c.sport]} ont +${v}.`;
    case "showman": return `+${v} par carte adverse ici.`;
    case "multisport": return `+${v} par autre sport de ton camp ici.`;
    case "legende": return `Toutes tes autres cartes ont +${v}.`;
    case "coupbas": return `À la pose : la carte adverse la plus forte ici perd ${v}.`;
    case "ko": return "À la pose : détruit la carte adverse la plus faible ici.";
    case "soumission": return "À la pose : détruit la carte adverse la plus forte ici.";
    case "pressing": return `À la pose : les cartes adverses ici perdent ${v}.`;
    case "recrue": return `À la pose : pioche ${v} carte${v > 1 ? "s" : ""}.`;
    case "remontada": return `À la pose : +${v} si tu perds ce terrain.`;
    case "relais": return `À la pose : ta carte la plus faible de chaque autre terrain gagne +${v}.`;
    case "coach": return `À la pose : les cartes de ta main gagnent +${v}.`;
    case "clutch": return `À la pose : +${v} si posée au tour 5 ou 6.`;
    case "icone": return "À la pose : double sa puissance de base.";
  }
}
