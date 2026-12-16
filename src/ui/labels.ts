import type { Card, PackKind, Sport } from "../game/types";
import { SPORT_NAMES } from "../game/constants";

/** Short position labels shown on the card (top-left, under the note). */
const POS: Record<Card["sport"], Record<string, string>> = {
  foot: {
    "Gardien": "GB", "Défenseur central": "DC", "Défenseur": "DEF", "Latéral gauche": "DG", "Latéral droit": "DD",
    "Milieu défensif": "MDC", "Milieu central": "MC", "Milieu": "MIL", "Milieu offensif": "MOC", "Milieu gauche": "MG",
    "Milieu droit": "MD", "Ailier gauche": "AG", "Ailier droit": "AD", "Ailier": "AIL", "Avant-centre": "BU",
    "Attaquant": "ATT", "Second attaquant": "SA", "Joueur": "JOU",
  },
  basket: { "Meneur": "MEN", "Arrière": "ARR", "Ailier": "AIL", "Ailier fort": "AF", "Pivot": "PIV", "Joueur": "JOU" },
  mma: {
    "Poids pailles": "PAI", "Poids mouches": "MOU", "Poids coqs": "COQ", "Poids plumes": "PLU", "Poids légers": "LÉG",
    "Mi-moyens": "MMO", "Poids moyens": "MOY", "Mi-lourds": "MLO", "Poids lourds": "LRD", "Combattant": "CBT",
  },
  catch: { "RAW": "RAW", "SMACKDOWN": "SD", "NXT": "NXT", "WWE": "WWE" },
};

export function posAbbr(c: Card): string {
  const women = /\(F\)\s*$/.test(c.pos);
  const p = c.pos.replace(/\s*\(F\)\s*$/, "");
  const a = POS[c.sport][p] ?? p.replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 3).toUpperCase();
  return women ? `${a}·F` : a;
}

const SPECIAL: Record<string, string> = { "gb-eng": "Angleterre", "gb-sct": "Écosse", "gb-wls": "Pays de Galles", "gb-nir": "Irlande du Nord" };
let names: Intl.DisplayNames | null = null;

/** Country in French from the flag code (the data's `nat` is in English). */
export function countryName(card: Card): string {
  if (!card.iso) return card.nat ?? "";
  if (SPECIAL[card.iso]) return SPECIAL[card.iso];
  try {
    names ??= new Intl.DisplayNames(["fr"], { type: "region" });
    return names.of(card.iso.toUpperCase()) ?? card.nat ?? "";
  } catch {
    return card.nat ?? "";
  }
}

const LETTERS: Record<string, string> = { ø: "o", đ: "d", ð: "d", ł: "l", ı: "i", ß: "ss", æ: "ae", œ: "oe" };
/** Lower case without accents, for searching: "mbappe" finds "Mbappé", "jorgen" finds "Jørgen", "yilmaz" finds "Yılmaz". */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[øđðłıßæœ]/g, (ch) => LETTERS[ch]);

/** The user asked the system for less motion. */
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const plural = (n: number, sing: string, plur: string) => `${n} ${n > 1 ? plur : sing}`;

/** What a pack holds, in one sentence (shop and opening screen). */
export function packDesc(kind: PackKind, sport?: Sport): string {
  if (kind === "elite") return "5 cartes, dont au moins 1 Rare. Épiques et Mythiques 3 fois plus fréquentes.";
  if (kind === "sport") return `5 cartes ${sport ? `de ${SPORT_NAMES[sport]}` : "du sport choisi"}, dont au moins 1 Peu commun.`;
  return "5 cartes, dont au moins 1 Peu commun.";
}

/** Label of the button that opens the waiting packs. */
export const openPacksLabel = (n: number) => (n ? `Ouvrir ${n > 1 ? `mes ${n}\u00a0packs` : "mon pack"}` : "Aucun pack");
