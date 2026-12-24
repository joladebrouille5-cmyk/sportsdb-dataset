/**
 * The season: ten divisions, the player and five clubs of the computer meeting twice, home and away. Pure functions.
 * In a fixture and in the table, the player's club is « user ».
 */
import { squadChemistry } from "../club/chemistry";
import { shortName, type ClubProfile } from "../club/crest";
import { ensurePlayable, type Squad } from "../club/squad";
import { hashSeed, makeRng } from "../core/rng";
import type { Save } from "../core/save";
import type { Card, Catalog } from "../data/types";
import { givePack, packRng, type PackId } from "../economy/packs";
import type { TeamSheet } from "../match/sports/foot/types";
import { makeAiClub, type AiClub } from "./aiclubs";
import { TOWNS } from "./towns";

export type { AiClub };

export const DIVISION_NOTE: Record<number, number> = {
  10: 60, 9: 63, 8: 66, 7: 69, 6: 72, 5: 75, 4: 78, 3: 81, 2: 84, 1: 87,
};
/** The five rivals of a season around the rating of its division. */
const OFFSETS = [-3, -1, 0, 1, 3];
export const ROUNDS = 10;

export interface Fixture { round: number; home: string; away: string; score: [number, number] | null }
export interface SeasonState {
  number: number;
  division: number;
  seed: number;
  /** The player's club name, which the table sorts by when all else is equal. */
  userName: string;
  clubs: AiClub[];
  fixtures: Fixture[];
  /** The round to play; the last one once the season is done. */
  round: number;
  done: boolean;
}
export interface StandingRow {
  club: string; p: number; w: number; d: number; l: number; gf: number; ga: number; pts: number; form: ("V" | "N" | "D")[];
}

/** The circle method: one club stays, the others turn around it; the second half mirrors the first. */
function calendar(ids: string[]): Fixture[] {
  const [still, ...turning] = ids as [string, ...string[]];
  const first: Fixture[] = [];
  for (let r = 0; r < ids.length - 1; r++) {
    const circle = [still, ...turning.slice(r), ...turning.slice(0, r)];
    for (let i = 0; i < ids.length / 2; i++) {
      const [a, b] = [circle[i]!, circle[ids.length - 1 - i]!];
      const swap = (i === 0 ? r : i) % 2 === 1;
      first.push({ round: r + 1, home: swap ? b : a, away: swap ? a : b, score: null });
    }
  }
  return [...first, ...first.map((f): Fixture => ({ round: f.round + ids.length - 1, home: f.away, away: f.home, score: null }))];
}

/** A new season. No rival takes the town, or the scoreboard code, of the player's club `userName`. */
export function newSeason(division: number, number: number, seed: number, cat: Catalog, userName = ""): SeasonState {
  const rng = makeRng(hashSeed("saison", seed, division, number));
  const used = new Set(userTaken(userName));
  const offsets = rng.shuffle(OFFSETS);
  // The strongest club is served first: at the top, there are hardly enough great cards for all.
  const strongest = offsets.map((_, i) => i).sort((a, b) => offsets[b]! - offsets[a]!);
  const clubs: AiClub[] = [];
  for (const i of strongest) clubs[i] = makeAiClub(rng.fork(`club:${i}`), DIVISION_NOTE[division]! + offsets[i]!, cat, used);
  const fixtures = calendar(rng.shuffle(["user", ...clubs.map((c) => c.id)]));
  return { number, division, seed, userName, clubs, fixtures, round: 1, done: false };
}

/** The seed of a match: closing the app and playing it again gives the same match for the same choices. */
export const matchSeed = (s: SeasonState, f: Fixture): number => hashSeed("match", s.seed, s.number, f.round, f.home, f.away);

/** How far a card of the computer may be from its club's rating to stand in for one gone from the catalogue. */
const STAND_IN = 3;

/**
 * A team ready for a match. The player's eleven must be complete; a rival whose card left the catalogue takes another
 * one of its level, outside `taken`.
 */
export function teamSheet(club: ClubProfile | AiClub, squad: Squad, cat: Catalog, taken: ReadonlySet<string> = new Set()): TeamSheet {
  const rival = "style" in club ? club : null;
  let team = squad;
  if (rival && [...squad.xi, ...squad.bench].some((id) => id !== null && !cat.byId.has(id))) {
    const kept = [...squad.xi, ...squad.bench].flatMap((id) => (id === null ? [] : cat.byId.get(id) ?? []));
    const spares = cat.cards.filter((c) => Math.abs(c.note - rival.note) <= STAND_IN && !taken.has(c.id));
    team = ensurePlayable(squad, [...kept, ...spares], cat);
  }
  const cards = (ids: (string | null)[]): Card[] => ids.flatMap((id) => (id === null ? [] : cat.byId.get(id) ?? []));
  const xi = cards(team.xi);
  if (xi.length !== team.xi.length) throw new Error("onze incomplet");
  return {
    name: club.name, short: club.short, crest: club.crest, squad: team, xi, bench: cards(team.bench),
    chem: squadChemistry(team, cat), style: rival?.style ?? null,
  };
}

/**
 * The team sheet of a rival of the season. A stand-in is no other rival's card: the clubs take theirs one after the
 * other, so that two of them never field the same one.
 */
export function rivalSheet(season: SeasonState, id: string, cat: Catalog): TeamSheet {
  const taken = new Set(season.clubs.flatMap((c) => [...c.squad.xi, ...c.squad.bench].flatMap((card) => card ?? [])));
  for (const club of season.clubs) {
    const sheet = teamSheet(club, club.squad, cat, taken);
    if (club.id === id) return sheet;
    for (const card of [...sheet.xi, ...sheet.bench]) taken.add(card.id);
  }
  throw new Error(`rival inconnu : ${id}`);
}

const collator = new Intl.Collator("fr");

/** The table: points, goal difference, goals scored, then name. */
export function standings(s: SeasonState): StandingRow[] {
  const names = new Map([["user", s.userName], ...s.clubs.map((c): [string, string] => [c.id, c.name])]);
  const rows = new Map([...names.keys()].map((club): [string, StandingRow] =>
    [club, { club, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] }]));
  for (const f of [...s.fixtures].sort((a, b) => a.round - b.round)) {
    if (!f.score) continue;
    const [home, away] = f.score;
    for (const [id, gf, ga] of [[f.home, home, away], [f.away, away, home]] as const) {
      const row = rows.get(id)!;
      const outcome = gf > ga ? "V" : gf < ga ? "D" : "N";
      row.p++;
      row[outcome === "V" ? "w" : outcome === "N" ? "d" : "l"]++;
      row.gf += gf;
      row.ga += ga;
      row.pts += outcome === "V" ? 3 : outcome === "N" ? 1 : 0;
      row.form.push(outcome);
    }
  }
  return [...rows.values()].sort((a, b) =>
    b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || collator.compare(names.get(a.club)!, names.get(b.club)!));
}

/** The player's match of the round to play; null once the season is over. */
export function userFixture(s: SeasonState): Fixture | null {
  if (s.done) return null;
  return s.fixtures.find((f) => f.round === s.round && (f.home === "user" || f.away === "user")) ?? null;
}

/** By rank, from the first: the coins in Division 10, and the pack. */
const PRIZES: { coins: number; pack: PackId | null }[] = [
  { coins: 3000, pack: "elite" }, { coins: 2000, pack: "sport" }, { coins: 1000, pack: null },
  { coins: 1000, pack: null }, { coins: 500, pack: null }, { coins: 500, pack: null },
];

/**
 * What the season is worth, read from the table. `move` is 1 for a promotion (to the division of the number below) and
 * -1 for a relegation: the first two go up, the last two go down, but for the ends of the ladder. In Division 1 the
 * first rank is the title.
 */
export function seasonOutcome(s: SeasonState): { rank: number; move: -1 | 0 | 1; coins: number; pack: PackId | null } {
  const rank = standings(s).findIndex((r) => r.club === "user") + 1;
  const move = rank <= 2 && s.division > 1 ? 1 : rank >= 5 && s.division < 10 ? -1 : 0;
  const prize = PRIZES[rank - 1]!;
  // A tenth more for each division climbed, in whole numbers.
  return { rank, move, coins: (prize.coins * (10 + (10 - s.division))) / 10, pack: prize.pack };
}

/** Keeps the player's town and code out of the rivals' reach. */
function userTaken(userName: string): string[] {
  if (!userName) return [];
  const bare = (text: string) => ` ${text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;
  const name = bare(userName);
  return [`short:${shortName(userName)}`, ...TOWNS.filter((t) => name.includes(bare(t.name))).map((t) => `town:${t.name}`)];
}

/**
 * Closes a finished season (coins, pack, promotion or relegation) and draws the next one; the first season when there is
 * none. A season under way changes nothing, so the rewards are paid once.
 */
export function startNextSeason(save: Save, cat: Catalog, now: number): Save {
  const last = save.season;
  if (last && !last.done) return save;
  let next = save;
  let { division } = save;
  if (last) {
    const { move, coins, pack } = seasonOutcome(last);
    division = last.division - move;
    next = { ...save, coins: save.coins + coins };
    if (pack) next = givePack(next, pack, packRng(next), cat, now);
  }
  const number = (last?.number ?? 0) + 1;
  // From the club and the number of the season: reloading the app draws the same rivals.
  const seed = hashSeed("saisons", save.createdAt, number);
  return { ...next, division, season: newSeason(division, number, seed, cat, save.club?.name) };
}
