/**
 * The football team: 11 starters placed on a formation's slots and 5 substitutes, as card ids.
 * Every function is pure: it returns a new squad, or the very same one when nothing changes.
 * A card is never twice in a squad.
 */
import type { Card, Catalog, FootPos } from "../data/types";
import { chemistryFactor, lineUpChemistry } from "./chemistry";
import { fit, FORMATIONS, type FormationId, type Slot } from "./formations";

export { fit };

export interface Squad { formation: FormationId; xi: (string | null)[]; bench: (string | null)[] }
export type SlotRef = { zone: "xi" | "bench"; index: number };

export const XI_SIZE = 11;
export const BENCH_SIZE = 5;

/** A team nobody has ever been put in. One emptied by hand, starters and bench, is taken for one too. */
export const neverBuilt = ({ xi, bench }: Squad): boolean => [...xi, ...bench].every((id) => id === null);

export function emptySquad(f: FormationId = "4-3-3"): Squad {
  return { formation: f, xi: Array<null>(XI_SIZE).fill(null), bench: Array<null>(BENCH_SIZE).fill(null) };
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

/** Which cards may stand at a position. */
type Suits = (card: Card, pos: FootPos) => boolean;
const anyone: Suits = () => true;

/**
 * The best cards for these slots. `prefer` puts some cards before others, whatever their rating; a slot that no
 * card `suits` stays empty.
 */
function bestFor(
  slots: Slot[], sorted: Card[], prefer: (c: Card) => number = () => 0, suits: Suits = anyone,
): (Card | null)[] {
  const pool = candidates(slots, sorted, prefer);
  const rank = new Map(pool.map((c, i) => [c, i]));
  // A card that does not suit weighs nothing, as an empty place: one that does always counts for far more.
  const line = assign(slots, pool, (slot, c) =>
    suits(c, slot.pos) ? weight(c, slot.pos, prefer(c), c.note * 1000 + 999 - rank.get(c)!) : 0);
  return line.map((c, i) => (c && suits(c, slots[i]!.pos) ? c : null));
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

/**
 * How many points of note × fit a place of the eleven may give up for the collectif. The team rating
 * alone barely sees one weak player: without this, a 79 would take over from a 92 for a few links.
 */
const CONCESSION = 5;

/**
 * The collectif counted in: from this eleven, the exchange that raises `note × chemistryFactor` the most,
 * of a starter with a card outside or of two starters, again and again until none raises it.
 * No place ever falls more than `CONCESSION` below what the eleven given had there. The goalkeeper stays
 * in goal and the outfield players outside, and no card goes where it does not `suit`. Ties go to the first
 * exchange found.
 */
function seekCollectif(formation: FormationId, xi: (Card | null)[], sorted: Card[], suits: Suits): (Card | null)[] {
  const slots = FORMATIONS[formation];
  const floor = slots.map((slot, i) => {
    const card = xi[i];
    return card ? value(card, slot.pos) - CONCESSION * 10 : 0;
  });
  /** Whether `card` may take a slot over from `from`, without breaking what the keeper's rule had right. */
  const may = (card: Card, from: Card, i: number) => {
    const { pos } = slots[i]!;
    return suits(card, pos) && value(card, pos) >= floor[i]! && (keeperRight(card, pos) || !keeperRight(from, pos));
  };
  // The only cards that can ever come in at each place.
  const eligible = slots.map((slot, i) => sorted.filter((c) => value(c, slot.pos) >= floor[i]!));
  let line = xi;
  let reached = noteOf(slots, line) * chemistryFactor(lineUpChemistry(formation, line).total);
  for (;;) {
    const current = line;
    const attempt = (changes: [slot: number, card: Card][]) => {
      const trial = current.slice();
      for (const [i, card] of changes) trial[i] = card;
      const note = noteOf(slots, trial);
      // Not even a perfect collectif would do: no need to count it.
      if (note * chemistryFactor(100) <= reached) return;
      const value = note * chemistryFactor(lineUpChemistry(formation, trial).total);
      if (value > reached) {
        reached = value;
        line = trial;
      }
    };
    const starters = new Set(current);
    current.forEach((card, i) => {
      if (!card) return;
      for (const other of eligible[i]!) {
        if (!starters.has(other) && may(other, card, i)) attempt([[i, other]]);
      }
      for (let j = i + 1; j < current.length; j++) {
        const other = current[j];
        if (other && may(other, card, i) && may(card, other, j)) attempt([[i, other], [j, card]]);
      }
    });
    if (line === current) return line;
  }
}

/**
 * The strongest team these cards make: the best eleven by note × fit, then exchanges for the collectif.
 * The bench is picked from the cards left. `cat` is not needed: the cards carry all that counts.
 */
export function autoBuild(cards: Card[], formation: FormationId, cat: Catalog, suits: Suits = anyone): Squad {
  const sorted = [...new Map(cards.map((c) => [c.id, c])).values()].sort(best);
  const start = bestFor(FORMATIONS[formation], sorted, undefined, suits);
  const line = seekCollectif(formation, start, sorted, suits);
  const xi = line.map((c) => c?.id ?? null);
  const starters = new Set(xi);
  return { formation, xi, bench: pickBench(sorted.filter((c) => !starters.has(c.id))) };
}

/**
 * The first team of a new club: every starter at a position of his own, the best such eleven. Cards that cannot
 * fill the pitch that way make the team « Équipe auto » would: no place is left empty that a card could fill.
 */
export function firstTeam(cards: Card[], formation: FormationId, cat: Catalog): Squad {
  const natural = autoBuild(cards, formation, cat, (card, pos) => fit(card, pos) === 1);
  return isComplete(natural) ? natural : autoBuild(cards, formation, cat);
}

/**
 * Makes the eleven playable with the player's own cards: a card not owned, or gone from the catalogue,
 * leaves the squad, and each hole takes the best owned card from outside it. The bench is drawn on when
 * nobody is left outside, when only a goalkeeper is left there for an outfield place, or for its goalkeeper
 * when the goal would go to an outfield player.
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

/** The rating of players already placed on these slots: see `squadNote`. */
function noteOf(slots: Slot[], xi: (Card | null | undefined)[]): number {
  // In tenths and whole numbers throughout, so that a half is rounded the same way every time.
  const tenths = slots.map((slot, i) => {
    const card = xi[i];
    return card ? value(card, slot.pos) : 0;
  });
  const sum = tenths.reduce((a, b) => a + b, 0);
  const above = tenths.reduce((a, e) => a + Math.max(0, e * XI_SIZE - sum), 0);
  return Math.round((sum * XI_SIZE + above) / (XI_SIZE * XI_SIZE * 10));
}

/**
 * The team's rating. With `e` = note × fit for each starter (0 for an empty slot) and `m` their mean:
 * `m` plus an 11th of what stands above it.
 */
export function squadNote(s: Squad, cat: Catalog): number {
  return noteOf(FORMATIONS[s.formation], s.xi.map((id) => (id === null ? null : cat.byId.get(id))));
}

export function isComplete(s: Squad): boolean {
  return s.xi.every((id) => id !== null);
}

export function inSquad(s: Squad, cardId: string): boolean {
  return s.xi.includes(cardId) || s.bench.includes(cardId);
}
