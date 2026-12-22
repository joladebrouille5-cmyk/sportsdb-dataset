import type { Save } from "../core/save";
import type { Card, FootPos, Rarity } from "./types";

export interface CardFilter {
  owned: "all" | "owned" | "missing";
  league?: string;
  club?: string;
  nation?: string;
  pos?: FootPos;
  rarity?: Rarity;
  q?: string;
}

export type CardSort = "note" | "recent" | "name" | "pos";

/** Positions from the goal to the front. */
export const POSITIONS: readonly FootPos[] = ["G", "DD", "DC", "DG", "MDC", "MC", "MOC", "AD", "AG", "BU"];

/** Letters that NFD does not take apart, and the curly apostrophe: typed without them on a phone keyboard. */
const PLAIN: Record<string, string> = {
  ø: "o", ł: "l", đ: "d", ð: "d", ı: "i", æ: "ae", œ: "oe", ß: "ss", þ: "th", "’": "'",
};

/** A text as a search compares it: no capitals, no accents. */
export function searchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[øłđðıæœßþ’]/g, (letter) => PLAIN[letter]!);
}

/** A card's names as searched, worked out once: a search runs over the whole catalogue at each letter typed. */
const names = new WeakMap<Card, string>();

function namesOf(card: Card): string {
  let text = names.get(card);
  if (text === undefined) {
    // The line break keeps a search from running over the two names.
    text = searchText(`${card.name}\n${card.short}`);
    names.set(card, text);
  }
  return text;
}

export function filterCards(cards: Card[], f: CardFilter, owned: Save["owned"]): Card[] {
  const q = searchText(f.q?.trim() ?? "");
  return cards.filter(
    (c) =>
      (f.owned === "all" || (f.owned === "owned") === Object.hasOwn(owned, c.id)) &&
      (f.league === undefined || c.league === f.league) &&
      (f.club === undefined || c.club === f.club) &&
      (f.nation === undefined || c.nation === f.nation) &&
      (f.pos === undefined || c.pos === f.pos) &&
      (f.rarity === undefined || c.rarity === f.rarity) &&
      (q === "" || namesOf(c).includes(q)),
  );
}

const collator = new Intl.Collator("fr");
const byName = (a: Card, b: Card) => collator.compare(a.name, b.name);
const byNote = (a: Card, b: Card) => b.note - a.note || byName(a, b);

/** A sorted copy. "recent": the cards owned, the latest first, then the others by rating. */
export function sortCards(cards: Card[], s: CardSort, owned: Save["owned"]): Card[] {
  const compare: Record<CardSort, (a: Card, b: Card) => number> = {
    note: byNote,
    name: byName,
    pos: (a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || byNote(a, b),
    recent: (a, b) => {
      const at = (c: Card) => (Object.hasOwn(owned, c.id) ? owned[c.id]!.at : -Infinity);
      const [x, y] = [at(a), at(b)];
      return x === y ? byNote(a, b) : y - x;
    },
  };
  return [...cards].sort(compare[s]);
}
