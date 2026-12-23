/**
 * The computer's clubs: a real town's name, a crest, and a football team made of the game's own cards, near a wanted
 * rating and with a plausible collectif. Pure: the same generator draws the same club.
 */
import { linkBetween, lineUpChemistry } from "../club/chemistry";
import { monogram, randomCrest, shortName, type Crest } from "../club/crest";
import { fit, FORMATION_IDS, FORMATIONS, type FormationId, type Slot } from "../club/formations";
import { BENCH_SIZE, squadNote, XI_SIZE, type Squad } from "../club/squad";
import type { Rng } from "../core/rng";
import type { Card, Catalog, FootPos } from "../data/types";
import { de } from "../match/sports/foot/french";
import { TACTICS } from "../match/sports/foot/tactics";
import type { TacticId } from "../match/sports/foot/types";
import { TOWNS, type Town } from "./towns";

export interface AiClub {
  id: string;
  name: string;
  short: string;
  crest: Crest;
  squad: Squad;
  note: number;
  /** The id of the best starter. */
  star: string;
  style: TacticId;
}

// --- The name ---

/** What the commentary can carry without falling back on its shortest lines. */
const NAME_MAX = 22;

/** The English towns that are cities: only their clubs are « City », and they are never « Town ». */
const CITIES: ReadonlySet<string> = new Set([
  "Ripon", "Lichfield", "Winchester", "Salisbury", "Truro", "Chichester", "Canterbury", "St Albans", "Ely",
]);

/** The Belgian towns where the Flemish « KV » sounds right. */
const FLEMISH: ReadonlySet<string> = new Set(["Ypres", "Tongres", "Hasselt", "Turnhout", "Ninove"]);

const before = (...forms: string[]) => (town: string) => forms.map((f) => `${f} ${town}`);
const FORMS: Record<Town["country"], (town: string) => string[]> = {
  fr: (town) => [...before("AS", "US", "FC", "SC", "Racing")(town), `Stade ${de(town)}`],
  en: (town) => [CITIES.has(town) ? "City" : "Town", "United", "Rovers", "Athletic"].map((f) => `${town} ${f}`),
  es: before("CD", "UD", "Real", "CF"),
  // No « SS »: in a French sentence, « de la SS … » cannot be said.
  it: before("US", "AC", "AS"),
  de: before("SV", "TSV", "VfB", "FC"),
  pt: before("SC", "GD", "CD", "FC"),
  nl: before("SV", "FC", "VV"),
  be: (town) => before("RFC", "FC", "RC", ...(FLEMISH.has(town) ? ["KV"] : []))(town),
};

/** The names a club of this town can take. */
export const clubNames = (town: Town): string[] => FORMS[town.country](town.name).filter((n) => [...n].length <= NAME_MAX);

const slug = (name: string): string =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

// --- The team ---

/** The ratings a squad is built to reach: the collectif aimed at, and how far from it goes unpunished. */
const CHEMISTRY_GOAL: [number, number] = [45, 65];
const CHEMISTRY_SLACK = 5;
/** At most this many starters from one club, and this many clubs giving that many: never a copy of a real team. */
const PER_CLUB = 3;
const FULL_CLUBS = 2;
/** The cards tried in a place when the eleven is improved, and the rounds of improvements. */
const TRIED = 40;
const ROUNDS = 4;
/** The substitutes stand this far under the starters: the best cards are left for the elevens still to build. */
const BENCH_GAP = 4;
const BENCH: FootPos[][] = [["G"], ["DC", "DD", "DG"], ["MC", "MDC", "MOC"], ["BU", "AD", "AG"], ["DC", "MC", "BU"]];

/** A forward never drops into the defence: the game allows it on a wing, a fan would not believe it. */
const DEFENCE: ReadonlySet<FootPos> = new Set(["DD", "DC", "DG"]);
const ATTACK: ReadonlySet<FootPos> = new Set(["AD", "AG", "BU"]);

/** A card's worth in a slot. */
const worth = (card: Card, pos: FootPos): number => card.note * fit(card, pos);

/**
 * The free cards a slot can take for a wanted worth: those at its position as near to it as there are enough of, and,
 * when the line runs dry, those of the neighbouring positions (forwards excepted for a defender's slot).
 */
function candidates(cat: Catalog, pos: FootPos, aim: number, used: ReadonlySet<string>, enough: number): Card[] {
  const free = (p: FootPos) => (cat.byPos.get(p) ?? []).filter((c) => !used.has(c.id));
  const near = (cards: Card[], window: number) => cards.filter((c) => Math.abs(worth(c, pos) - aim) <= window);
  const own = free(pos);
  let found = near(own, 3);
  if (found.length >= enough) return found;
  const others = pos === "G" ? [] : [...cat.byPos.keys()].flatMap((p) => {
    const cards = p === pos || (DEFENCE.has(pos) && ATTACK.has(p)) ? [] : free(p);
    return cards.length > 0 && fit(cards[0]!, pos) === 0.9 ? cards : [];
  });
  const all = [...own, ...others];
  for (let window = 5; window <= 100; window += 2) {
    found = near(all, window);
    if (found.length >= enough) break;
  }
  return found;
}

/** The slots in an order where each one, but the first, is linked to one already taken. */
function linkedOrder(slots: Slot[], rng: Rng): number[] {
  const order = [rng.int(0, slots.length - 1)];
  for (let k = 0; order.length < slots.length; k++) {
    for (const next of rng.shuffle(slots[order[k]!]!.links)) if (!order.includes(next)) order.push(next);
  }
  return order;
}

/** How many starters break the rule on clubs. */
function crowding(xi: (Card | null)[]): number {
  const counts = new Map<string, number>();
  for (const card of xi) if (card) counts.set(card.club, (counts.get(card.club) ?? 0) + 1);
  let over = 0;
  let full = 0;
  for (const n of counts.values()) {
    over += Math.max(0, n - PER_CLUB);
    if (n >= PER_CLUB) full++;
  }
  return over + Math.max(0, full - FULL_CLUBS);
}

/**
 * Eleven cards for a formation: first one slot after the other, each card chosen for what it shares with its neighbours,
 * then exchanges until the rating and the collectif are right.
 */
function buildXi(rng: Rng, formation: FormationId, target: number, cat: Catalog, used: ReadonlySet<string>): Card[] {
  const slots = FORMATIONS[formation];
  const league = rng.pick(Object.keys(cat.leagues));
  const chemistryGoal = rng.int(...CHEMISTRY_GOAL);
  const xi: (Card | null)[] = slots.map(() => null);
  const taken = new Set(used);
  /** What a card shares with the players around a slot. */
  const links = (card: Card, i: number) =>
    slots[i]!.links.reduce((sum, j) => sum + (xi[j] ? linkBetween(card, xi[j]!).points : 0), 0);
  const allowed = (card: Card, i: number) => {
    const trial = xi.slice();
    trial[i] = card;
    return crowding(trial) === 0;
  };

  // The rating stands a little above the mean of the cards.
  const mean = target - 0.5;
  let sum = 0;
  linkedOrder(slots, rng).forEach((i, placedSoFar) => {
    // What the cards already taken gave too much or too little is made up for by the next ones.
    const aim = Math.min(mean + 3, Math.max(mean - 3, (mean * XI_SIZE - sum) / (XI_SIZE - placedSoFar)));
    const pool = candidates(cat, slots[i]!.pos, aim, taken, 6);
    const free = pool.filter((c) => allowed(c, i));
    const score = new Map((free.length > 0 ? free : pool).map((c) => [
      c,
      1.5 * Math.min(links(c, i), 5) + (c.league === league ? 1.5 : 0) - Math.abs(worth(c, slots[i]!.pos) - aim) + 2 * rng.next(),
    ]));
    const card = [...score.keys()].reduce((a, b) => (score.get(b)! > score.get(a)! ? b : a));
    xi[i] = card;
    taken.add(card.id);
    sum += worth(card, slots[i]!.pos);
  });

  /** 0 for a team as wanted. */
  const flaws = (): number => {
    const cards = xi as Card[];
    const note = squadNote({ formation, xi: cards.map((c) => c.id), bench: [] }, cat);
    const chemistry = lineUpChemistry(formation, cards).total;
    const uneven = cards.reduce((a, c, i) => a + Math.max(0, Math.abs(worth(c, slots[i]!.pos) - target) - 5), 0);
    return 12 * Math.abs(note - target) + Math.max(0, Math.abs(chemistry - chemistryGoal) - CHEMISTRY_SLACK) +
      50 * crowding(cards) + 0.3 * uneven;
  };
  let reached = flaws();
  for (let round = 0; round < ROUNDS && reached > 0; round++) {
    let better = false;
    for (const i of rng.shuffle(slots.map((_, i) => i))) {
      // The cards that share the most with the neighbours are the ones worth trying.
      const pool = rng.shuffle(candidates(cat, slots[i]!.pos, target, taken, 6))
        .map((card) => ({ card, shared: links(card, i) }))
        .sort((a, b) => b.shared - a.shared);
      for (const { card } of pool.slice(0, TRIED)) {
        const held = xi[i]!;
        xi[i] = card;
        const value = flaws();
        if (value < reached) {
          reached = value;
          taken.delete(held.id);
          taken.add(card.id);
          better = true;
        } else xi[i] = held;
      }
    }
    if (!better) break;
  }
  return xi as Card[];
}

/**
 * A club of the computer rated about `target`. `used` holds what the other clubs of the season took (cards, town,
 * scoreboard code, field colour) and takes what this one does: build the strongest club first.
 */
export function makeAiClub(rng: Rng, target: number, cat: Catalog, used: Set<string>): AiClub {
  const town = rng.pick(TOWNS.filter((t) => !used.has(`town:${t.name}`) && !used.has(`short:${shortName(t.name)}`)));
  const name = rng.pick(clubNames(town));
  const short = shortName(town.name);
  let crest = randomCrest(rng, monogram(name));
  while (used.has(`color:${crest.c1}`)) crest = randomCrest(rng, crest.mono);
  used.add(`town:${town.name}`).add(`short:${short}`).add(`color:${crest.c1}`);

  const formation = rng.pick(FORMATION_IDS);
  const xi = buildXi(rng, formation, target, cat, used);
  for (const card of xi) used.add(card.id);
  const bench = BENCH.slice(0, BENCH_SIZE).map((positions) => {
    const pos = rng.pick(positions);
    const card = rng.pick(candidates(cat, pos, target - BENCH_GAP, used, 4));
    used.add(card.id);
    return card.id;
  });

  const squad: Squad = { formation, xi: xi.map((c) => c.id), bench };
  const star = xi.reduce((a, b) => (b.note > a.note ? b : a)).id;
  const style = rng.pick(Object.keys(TACTICS) as TacticId[]);
  return { id: slug(town.name), name, short, crest, squad, note: squadNote(squad, cat), star, style };
}
