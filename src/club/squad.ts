/**
 * The football team: 11 starters placed on a formation's slots and 5 substitutes, as card ids.
 * Every function is pure: it returns a new squad, or the very same one when nothing changes.
 * A card is never twice in a squad.
 */
import type { Card, Catalog, FootPos } from "../data/types";
import { FORMATIONS, type FormationId, type Slot } from "./formations";

export interface Squad { formation: FormationId; xi: (string | null)[]; bench: (string | null)[] }
export type SlotRef = { zone: "xi" | "bench"; index: number };

export const XI_SIZE = 11;
export const BENCH_SIZE = 5;

export function emptySquad(f: FormationId = "4-3-3"): Squad {
  return { formation: f, xi: Array<null>(XI_SIZE).fill(null), bench: Array<null>(BENCH_SIZE).fill(null) };
}

/** Positions next to each other, both ways. A goalkeeper has no neighbour. */
const NEIGHBOURS: [FootPos, FootPos][] = [
  ["DC", "DD"], ["DC", "DG"], ["DC", "MDC"], ["DD", "DG"], ["DD", "AD"], ["DG", "AG"], ["MDC", "MC"],
  ["MC", "MOC"], ["MOC", "BU"], ["MOC", "AG"], ["MOC", "AD"], ["AG", "AD"], ["AG", "BU"], ["AD", "BU"],
];
const NEAR = new Set(NEIGHBOURS.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));

export function fit(card: Card, pos: FootPos): 1 | 0.9 | 0.8 {
  if (card.pos === pos) return 1;
  return NEAR.has(`${card.pos}-${pos}`) ? 0.9 : 0.8;
}

// --- Exact assignment ---

/** Note × fit in tenths, so that equal values are equal numbers. */
const value = (card: Card, pos: FootPos): number => card.note * Math.round(fit(card, pos) * 10);

/** The goalkeeper in goal and the others outside: no rating makes up for breaking this. */
const keeperRight = (card: Card, pos: FootPos): boolean => (card.pos === "G") === (pos === "G");

/**
 * Weight of a card in a slot, compared as a whole number: first the goalkeeper in goal, then `prefer`
 * (0 or 1), then note × fit; `tie` (below a million) only decides between equal teams.
 */
function weight(card: Card, pos: FootPos, prefer: number, tie: number): number {
  const main = ((keeperRight(card, pos) ? 2 : 0) + prefer) * 100_000 + value(card, pos);
  return main * 1e8 + tie;
}

/**
 * The assignment of at most one card per slot with the highest total weight (Hungarian algorithm).
 * Weights are positive, so as many slots as possible are filled.
 */
function assign<S, C>(slots: S[], cards: C[], weigh: (slot: S, card: C) => number): (C | null)[] {
  const n = slots.length;
  if (n === 0) return [];
  // Columns past the cards are empty places, of weight 0: there are always enough columns.
  const m = cards.length + n;
  const cost = slots.map((s) => Array.from({ length: m }, (_, j) => (j < cards.length ? -weigh(s, cards[j]!) : 0)));
  const u = Array<number>(n + 1).fill(0);
  const v = Array<number>(m + 1).fill(0);
  const rowOf = Array<number>(m + 1).fill(0);
  const way = Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    rowOf[0] = i;
    let col = 0;
    const min = Array<number>(m + 1).fill(Infinity);
    const used = Array<boolean>(m + 1).fill(false);
    do {
      used[col] = true;
      const row = rowOf[col]!;
      let delta = Infinity;
      let next = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const reduced = cost[row - 1]![j - 1]! - u[row]! - v[j]!;
        if (reduced < min[j]!) {
          min[j] = reduced;
          way[j] = col;
        }
        if (min[j]! < delta) {
          delta = min[j]!;
          next = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[rowOf[j]!]! += delta;
          v[j]! -= delta;
        } else min[j]! -= delta;
      }
      col = next;
    } while (rowOf[col] !== 0);
    do {
      const prev = way[col]!;
      rowOf[col] = rowOf[prev]!;
      col = prev;
    } while (col !== 0);
  }
  const out = Array<C | null>(n).fill(null);
  for (let j = 1; j <= cards.length; j++) if (rowOf[j] !== 0) out[rowOf[j]! - 1] = cards[j - 1]!;
  return out;
}

const collator = new Intl.Collator("fr");
/** Highest note first, then by name: the order every tie is settled with. */
const best = (a: Card, b: Card): number =>
  b.note - a.note || collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The cards worth looking at, from a list sorted by `best`: for each slot, the first 11 of each kind of
 * card (same fit, same preference). The 10 other slots cannot take all of them, so no optimum is lost.
 */
function candidates(slots: Slot[], sorted: Card[], prefer: (c: Card) => number): Card[] {
  const taken = slots.map(() => new Map<string, number>());
  return sorted.filter((card) => {
    let keep = false;
    slots.forEach((slot, i) => {
      const kind = `${fit(card, slot.pos)} ${prefer(card)} ${keeperRight(card, slot.pos)}`;
      const n = taken[i]!.get(kind) ?? 0;
      if (n >= XI_SIZE) return;
      taken[i]!.set(kind, n + 1);
      keep = true;
    });
    return keep;
  });
}

/** The best cards for these slots. `prefer` puts some cards before others, whatever their rating. */
function bestFor(slots: Slot[], sorted: Card[], prefer: (c: Card) => number = () => 0): (Card | null)[] {
  const pool = candidates(slots, sorted, prefer);
  const rank = new Map(pool.map((c, i) => [c, i]));
  return assign(slots, pool, (slot, c) => weight(c, slot.pos, prefer(c), c.note * 1000 + 999 - rank.get(c)!));
}

// --- Building and changing a squad ---

const LINES: FootPos[][] = [["DD", "DC", "DG"], ["MDC", "MC", "MOC"], ["AD", "AG", "BU"]];

/** A goalkeeper if there is one, the best of defence, midfield and attack, then the best left. */
function pickBench(rest: Card[]): (string | null)[] {
  const picked: Card[] = [];
  const take = (wanted: (c: Card) => boolean) => {
    const found = rest.find((c) => !picked.includes(c) && wanted(c));
    if (found) picked.push(found);
  };
  take((c) => c.pos === "G");
  for (const line of LINES) take((c) => line.includes(c.pos));
  // A second goalkeeper only when nobody else is left.
  while (picked.length < BENCH_SIZE) {
    const before = picked.length;
    take((c) => c.pos !== "G");
    if (picked.length === before) take(() => true);
    if (picked.length === before) break;
  }
  return Array.from({ length: BENCH_SIZE }, (_, i) => picked[i]?.id ?? null);
}

export function autoBuild(cards: Card[], formation: FormationId, cat: Catalog): Squad {
  const sorted = [...new Map(cards.map((c) => [c.id, c])).values()].sort(best);
  const xi = bestFor(FORMATIONS[formation], sorted).map((c) => c?.id ?? null);
  const starters = new Set(xi);
  return { formation, xi, bench: pickBench(sorted.filter((c) => !starters.has(c.id))) };
}

/**
 * Makes the eleven playable with the player's own cards: a card not owned, or gone from the catalogue,
 * leaves the squad, and each hole takes the best owned card from outside it. The bench is drawn on when
 * nobody is left outside, or for its goalkeeper when the goal would go to an outfield player.
 * With fewer than 11 cards owned some holes remain: check `isComplete`.
 */
export function ensurePlayable(s: Squad, owned: Card[], cat: Catalog): Squad {
  const mine = new Set(owned.map((c) => c.id));
  let next = s;
  for (const id of [...s.xi, ...s.bench]) {
    if (id !== null && !(mine.has(id) && cat.byId.has(id))) next = removeCard(next, id);
  }
  const holes = next.xi.flatMap((id, i) => (id === null ? [i] : []));
  if (holes.length === 0) return next;
  const starters = new Set(next.xi);
  const benched = new Set(next.bench);
  const free = [...mine].filter((id) => !starters.has(id)).flatMap((id) => cat.byId.get(id) ?? []).sort(best);
  const slots = holes.map((i) => FORMATIONS[next.formation][i]!);
  const picks = bestFor(slots, free, (c) => (benched.has(c.id) ? 0 : 1));
  picks.forEach((card, k) => {
    if (card) next = placeCard(next, card.id, { zone: "xi", index: holes[k]! });
  });
  return next;
}

/**
 * Puts a card in a place. A card already in the squad swaps with the occupant; one from outside takes
 * the place and the occupant leaves the squad.
 */
export function placeCard(s: Squad, cardId: string, to: SlotRef): Squad {
  if (!Number.isInteger(to.index) || to.index < 0 || to.index >= s[to.zone].length) return s;
  const occupant = s[to.zone][to.index]!;
  if (occupant === cardId) return s;
  const next: Squad = { ...s, xi: [...s.xi], bench: [...s.bench] };
  for (const zone of ["xi", "bench"] as const) {
    const i = next[zone].indexOf(cardId);
    if (i >= 0) next[zone][i] = occupant;
  }
  next[to.zone][to.index] = cardId;
  return next;
}

/**
 * The same eleven, shared out again over the new slots, the goalkeeper staying in goal: the highest total
 * of note × fit less d² / 200, `d` being the way from the old slot to the new one in % of the pitch.
 * A player goes a long way across the pitch only when it is worth it for the team. Equal totals are
 * settled by the order of `best`. The bench does not change.
 */
export function changeFormation(s: Squad, f: FormationId, cat: Catalog): Squad {
  if (s.formation === f) return s;
  const from = FORMATIONS[s.formation];
  const starters = s.xi
    .flatMap((id, i) => {
      const card = id === null ? undefined : cat.byId.get(id);
      return card ? [{ card, at: from[i]! }] : [];
    })
    .sort((a, b) => best(a.card, b.card));
  const xi = assign(FORMATIONS[f], starters, (slot, p) => {
    const moved = (slot.x - p.at.x) ** 2 + (slot.y - p.at.y) ** 2;
    // Times 200, in whole numbers. The goalkeeper's share outweighs the rest; 100 000 keeps it positive.
    const inGoal = keeperRight(p.card, slot.pos) ? 1e7 : 0;
    return inGoal + 100_000 + 20 * value(p.card, slot.pos) - moved;
  }).map((p) => p?.card.id ?? null);
  return { formation: f, xi, bench: s.bench };
}

export function removeCard(s: Squad, cardId: string): Squad {
  if (!inSquad(s, cardId)) return s;
  const without = (list: (string | null)[]) => list.map((id) => (id === cardId ? null : id));
  return { ...s, xi: without(s.xi), bench: without(s.bench) };
}

/**
 * The team's rating. With `e` = note × fit for each starter (0 for an empty slot) and `m` their mean:
 * `m` plus an 11th of what stands above it.
 */
export function squadNote(s: Squad, cat: Catalog): number {
  // In tenths and whole numbers throughout, so that a half is rounded the same way every time.
  const tenths = FORMATIONS[s.formation].map((slot, i) => {
    const id = s.xi[i];
    const card = id == null ? undefined : cat.byId.get(id);
    return card ? value(card, slot.pos) : 0;
  });
  const sum = tenths.reduce((a, b) => a + b, 0);
  const above = tenths.reduce((a, e) => a + Math.max(0, e * XI_SIZE - sum), 0);
  return Math.round((sum * XI_SIZE + above) / (XI_SIZE * XI_SIZE * 10));
}

export function isComplete(s: Squad): boolean {
  return s.xi.every((id) => id !== null);
}

export function inSquad(s: Squad, cardId: string): boolean {
  return s.xi.includes(cardId) || s.bench.includes(cardId);
}
