import type { Rng } from "../core/rng";
import type { Catalog } from "../data/catalog";

/*
 * The club's identity: what its name is worth on a scoreboard and on a crest, and the crest itself as data. Drawn by
 * src/ui/components/CrestView.tsx. Nothing here belongs to one sport.
 */

export const CREST_SHAPES = ["ecu", "rond", "bouclier", "losange", "hexa", "fanion"] as const;
export const CREST_PATTERNS = ["uni", "bande", "tierce", "chevron", "rayures", "quartiers"] as const;
export type CrestShape = (typeof CREST_SHAPES)[number];
export type CrestPattern = (typeof CREST_PATTERNS)[number];
/** c1: the field; c2: its pattern and the rim; c3: the letters and the lines. */
export interface Crest { shape: CrestShape; pattern: CrestPattern; c1: string; c2: string; c3: string; mono: string; stars: 0 | 1 | 2 | 3 }
export interface ClubProfile { name: string; short: string; crest: Crest; founded: number }

/** Colours of real jerseys, and how a screen reader names them. */
const JERSEYS = [
  ["#c8102e", "Rouge"], ["#7a1431", "Grenat"], ["#f26a1b", "Orange"], ["#ffd100", "Jaune"], ["#00843d", "Vert"],
  ["#0b4f30", "Vert sapin"], ["#00a3ad", "Turquoise"], ["#6cb4e4", "Bleu ciel"], ["#1d4ed8", "Bleu roi"],
  ["#0b1f4d", "Bleu marine"], ["#5b2a86", "Violet"], ["#e8709c", "Rose"], ["#f7f5f0", "Blanc"], ["#121212", "Noir"],
] as const;
export const CREST_COLORS: readonly string[] = JERSEYS.map(([hex]) => hex);
export const CREST_COLOR_NAMES: readonly string[] = JERSEYS.map(([, name]) => name);
const WHITE = "#f7f5f0";
const BLACK = "#121212";

/** The contrast the letters keep with what is behind them. */
export const MONO_CONTRAST = 3;
/** Under this, a pattern is hardly seen on its field. */
const PATTERN_CONTRAST = 2;

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG contrast ratio of two #rrggbb colours, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** The colour of a crest's outer rim: a plain field shows its second colour there, a pattern the letters'. */
export const rimColor = (crest: Crest): string => (crest.pattern === "uni" ? crest.c2 : crest.c3);

/** The ink the crests are drawn on (--ink, tokens.css). */
const GROUND = "#06120f";
/** Under this, a rim melts into the ground: black, navy. */
const RIM_CONTRAST = 1.6;

/** Whether a crest needs a keyline outside its rim to keep its shape on the ink. */
export const needsKeyline = (crest: Crest): boolean => contrast(rimColor(crest), GROUND) < RIM_CONTRAST;

/** White or black, whichever reads better on `behind`: one of the two always reads. */
const inkOn = (behind: string): string => (contrast(WHITE, behind) >= contrast(BLACK, behind) ? WHITE : BLACK);

/** The same crest, with a pattern that shows and letters that read; itself when it already is. */
export function legible(crest: Crest): Crest {
  let { c2, c3 } = crest;
  if (c2 === crest.c1) c2 = inkOn(crest.c1);
  if (contrast(c3, crest.c1) < MONO_CONTRAST) c3 = contrast(c2, crest.c1) >= MONO_CONTRAST ? c2 : inkOn(crest.c1);
  return c2 === crest.c2 && c3 === crest.c3 ? crest : { ...crest, c2, c3 };
}

/**
 * The crest with one of its colours changed, still readable: giving the field the pattern's colour (or the other way
 * round) swaps them, letters that would be lost on a new field change with it, and letters that would not read are
 * refused (the same crest comes back).
 */
export function paint(crest: Crest, slot: "c1" | "c2" | "c3", color: string): Crest {
  if (slot === "c3") return contrast(color, crest.c1) >= MONO_CONTRAST && color !== crest.c3 ? { ...crest, c3: color } : crest;
  const other = slot === "c1" ? "c2" : "c1";
  const next = { ...crest, [slot]: color };
  if (next[other] === color) next[other] = crest[slot];
  return legible(next);
}

/** A new crest: two colours that read against each other, letters that read on the field, no star yet. */
export function randomCrest(rng: Rng, mono: string): Crest {
  const c1 = rng.pick(CREST_COLORS);
  const c2 = rng.pick(CREST_COLORS.filter((c) => c !== c1 && contrast(c, c1) >= PATTERN_CONTRAST));
  // Real kits mostly keep to two colours: the second one does for the letters when it can.
  const c3 = contrast(c2, c1) >= MONO_CONTRAST && rng.chance(0.7) ? c2 : inkOn(c1);
  return { shape: rng.pick(CREST_SHAPES), pattern: rng.pick(CREST_PATTERNS), c1, c2, c3, mono, stars: 0 };
}

/* --- The name -------------------------------------------------------------------------------------------------- */

const MIN_NAME = 2;
export const MAX_NAME = 24;

/** Real towns without a club in the game, to start from. */
export const CLUB_SUGGESTIONS: readonly string[] = [
  "Racing Colmar", "AS Vannes", "US Saint-Malo", "FC Albi", "Stade Niortais", "AS Arles", "Racing Bayonne",
  "FC Béziers", "US Chartres", "AS Cholet", "Racing Dole", "Stade d’Épinal", "Gap FC", "US Mâcon",
  "FC Narbonne", "AS Quimper", "Union Roanne", "FC Sète", "Tarbes FC", "Olympique Alès", "US Saint-Nazaire",
];

/** As it is stored: no space at the ends nor two in a row. */
export function cleanClubName(name: string): string {
  return name.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Without accents nor the letters that hide one, for comparing names and writing codes. */
function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[œŒ]/g, "OE")
    .replace(/[æÆ]/g, "AE")
    .replace(/ß/g, "SS")
    .replace(/[øØ]/g, "O")
    .replace(/[łŁ]/g, "L")
    .replace(/[đĐ]/g, "D");
}

const bare = (name: string): string => plain(name).toLowerCase().replace(/[^a-z0-9]/g, "");
const wordsOf = (name: string): string[] => name.split(/[^\p{L}\p{M}0-9]+/u).filter(Boolean);

const ARTICLES: ReadonlySet<string> = new Set(["de", "du", "des", "la", "le", "les", "d", "l"]);
/** Abbreviations of « football club » and the like: whole on a crest, even typed in lower case. */
const INITIALS: ReadonlySet<string> = new Set(["fc", "as", "us", "sc", "ac", "rc", "cd", "sv"]);
const CLUB_WORDS: ReadonlySet<string> = new Set([
  ...INITIALS, "racing", "stade", "olympique", "union", "sporting", "athletic", "real", "town", "united", "city",
]);
const key = (word: string): string => plain(word).toLowerCase();

/** Up to 3 letters for the crest: « FC Omnisport » → « FCO », « Racing Albi » → « RA ». */
export function monogram(name: string): string {
  const words = wordsOf(name);
  const telling = words.filter((w) => !ARTICLES.has(key(w)));
  return (telling.length ? telling : words)
    .map((w) => (/^\p{Lu}{2,3}$/u.test(w) || INITIALS.has(key(w)) ? w : [...w][0]!))
    .map((w) => plain(w).toUpperCase())
    .join("")
    .slice(0, 3);
}

/** The 3 letters of the scoreboard: « FC Omnisport » → « OMN », « AS Saint-Malo » → « STM ». */
export function shortName(name: string): string {
  const words = wordsOf(name).map((w) => plain(w).toUpperCase());
  const telling = words.filter((w) => !CLUB_WORDS.has(w.toLowerCase()) && !ARTICLES.has(w.toLowerCase()));
  const kept = telling.length ? telling : words;
  const [first = "", ...rest] = kept;
  let code = first.slice(0, 3);
  // Saint-Malo is STM on a scoreboard.
  if (/^(SAINTE?|STE?)$/.test(first) && rest[0]) code = `ST${rest[0][0]}`;
  // Too short: the letters that follow, then those of the words skipped.
  code += [...rest, ...words.filter((w) => !kept.includes(w))].join("");
  return code.padEnd(3, "X").slice(0, 3);
}

/** What to tell the player, or null for a name a club can take. */
export function validateClubName(name: string, cat: Catalog): string | null {
  const clean = cleanClubName(name);
  if (!clean) return "Donne un nom à ton club.";
  if ([...clean].length < MIN_NAME) return `${MIN_NAME} lettres au moins.`;
  if ([...clean].length > MAX_NAME) return `${MAX_NAME} lettres au plus.`;
  if (!/^[\p{Script=Latin}0-9 '’.&-]+$/u.test(clean) || !bare(clean)) return "Lettres, chiffres et traits d’union seulement.";
  const wanted = bare(clean);
  if (Object.values(cat.clubs).some((c) => bare(c.name) === wanted)) return "Ce club existe déjà.";
  return null;
}
