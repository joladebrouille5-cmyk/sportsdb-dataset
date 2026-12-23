/**
 * How names behave in a French sentence: « d’Odobert » but « de Hakimi », « le FC Albi » but « Kendal Town ». Pure.
 */

/** Names whose H is silent, French and Spanish ones for the most part: every other H stands as a consonant. */
const SILENT_H: ReadonlySet<string> = new Set([
  "Hainaut", "Hazard", "Henry", "Hermoso", "Hernandez", "Hernando", "Hernández", "Herrando", "Herrera", "Herrero",
  "Hidalgo", "Hincapié", "Hinojo", "Honorat",
]);

/** Whether « de » and « que » lose their vowel before this name. Y never makes them: « de Yamal ». */
export function elides(name: string): boolean {
  const first = name.normalize("NFD")[0]?.toLowerCase() ?? "";
  return "aeiouøœæ".includes(first) || SILENT_H.has(name);
}

export const de = (name: string): string => (elides(name) ? `d’${name}` : `de ${name}`);
export const que = (name: string): string => (elides(name) ? `qu’${name}` : `que ${name}`);

/** The first words that call for an article: « le Racing Albi », « l’US Saint-Malo ». */
const LE: ReadonlySet<string> = new Set([
  "fc", "rc", "sc", "cd", "cf", "cs", "ca", "cp", "gd", "sv", "tsv", "tsg", "vfb", "vfl", "vfr", "kv", "rfc", "vv",
  "racing", "stade", "real", "sporting", "royal", "red", "club",
]);
const L: ReadonlySet<string> = new Set([
  "as", "us", "ac", "aj", "ea", "es", "ud", "uc", "ogc", "olympique", "union", "unión", "étoile", "entente",
  "athletic", "atlético", "avenir",
]);

export interface ClubForms {
  /** As a subject or after « pour »: « le FC Albi ». */
  name: string;
  /** « du FC Albi ». */
  de: string;
  /** « au FC Albi ». */
  a: string;
}

export function clubForms(name: string): ClubForms {
  const [first = "", ...rest] = name.split(" ");
  const word = first.toLowerCase();
  if (rest.length > 0) {
    const after = rest.join(" ");
    // The article is part of the name.
    if (word === "le") return { name, de: `du ${after}`, a: `au ${after}` };
    // Every verb is in the singular: « L’équipe des Aigles gagne », never « Les Aigles gagne ».
    if (word === "les") return { name: `l’équipe des ${after}`, de: `des ${after}`, a: `à l’équipe des ${after}` };
  }
  if (LE.has(word)) return { name: `le ${name}`, de: `du ${name}`, a: `au ${name}` };
  if (L.has(word)) return { name: `l’${name}`, de: `de l’${name}`, a: `à l’${name}` };
  return { name, de: de(name), a: `à ${name}` };
}
