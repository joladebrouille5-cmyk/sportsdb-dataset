/**
 * A regular player, followed day by day: 30 minutes, that is the free pack, 8 matches, the objectives they bring, and a
 * Classique as soon as 1 000 coins are there. Played with the game's own functions, so that the figures move with them.
 * The mercato is left aside: it can only speed things up.
 */
import { FORMATIONS } from "../club/formations";
import { autoBuild, firstTeam, isComplete } from "../club/squad";
import { hashSeed, makeRng } from "../core/rng";
import { newSave, type Save } from "../core/save";
import type { Card, Catalog } from "../data/types";
import type { Side } from "../match/engine";
import { simulateQuick } from "../match/sports/foot/sim";
import type { TacticId } from "../match/sports/foot/types";
import { finishMatch } from "../modes/finish";
import { claim, isDone, openPack, settleObjectives } from "../modes/objectives";
import { matchSeed, rivalSheet, startNextSeason, teamSheet, userFixture } from "../modes/season";
import { buyPack, claimFreePack, PACKS, packRng } from "./packs";

export const MATCHES_A_DAY = 8;

/** Per day, from 0 (before the first one) to `days`: the share of players who have been there by its end. */
export interface ProgressionReport { days: number; firstEliteByDay: number[]; allGoldByDay: number[] }

export interface ProgressionDetail extends ProgressionReport {
  /** Means per player over the days played. */
  matches: number;
  winRate: number;
  classiques: number;
  dailyDone: number;
  weeklyDone: number;
  /** Median division and number of cards at the end of each day. */
  division: number[];
  cards: number[];
}

const crest = { shape: "ecu", pattern: "uni", c1: "#0b4f30", c2: "#f7f5f0", c3: "#f7f5f0", mono: "FC", stars: 0 } as const;

const owned = (save: Save, cat: Catalog): Card[] => Object.keys(save.owned).flatMap((id) => cat.byId.get(id) ?? []);
/** « Équipe auto », with all the club's cards. */
const rebuild = (save: Save, cat: Catalog): Save =>
  ({ ...save, squads: { ...save.squads, foot: autoBuild(owned(save, cat), save.squads.foot.formation, cat) } });

const hasElite = (save: Save, cat: Catalog): boolean => owned(save, cat).some((c) => c.rarity === 3);
const allGold = (save: Save, cat: Catalog): boolean =>
  save.squads.foot.xi.length === FORMATIONS[save.squads.foot.formation].length &&
  save.squads.foot.xi.every((id) => (cat.byId.get(id ?? "")?.rarity ?? 0) >= 2);

/** The player takes the tactic today's or the week's objective asks to win with. */
function tacticFor(save: Save): TacticId {
  const st = save.objectives;
  const asked = st && [...st.daily, ...st.weekly].find((o) => o.kind === "tactique" && !isDone(o));
  return (asked?.param as TacticId | undefined) ?? "equilibre";
}

/** Plays the match of the round, the eleven as it stands, and counts it. */
function playMatch(save: Save, cat: Catalog, now: number): { save: Save; won: boolean } {
  const season = save.season!;
  const fixture = userFixture(season)!;
  const side: Side = fixture.home === "user" ? "home" : "away";
  const mine = teamSheet(save.club!, save.squads.foot, cat);
  const theirs = rivalSheet(season, side === "home" ? fixture.away : fixture.home, cat);
  const tactic = tacticFor(save);
  const result = simulateQuick({
    seed: matchSeed(season, fixture),
    home: side === "home" ? mine : theirs,
    away: side === "home" ? theirs : mine,
    userSide: side,
    tactics: side === "home" ? [tactic, "equilibre"] : ["equilibre", tactic],
  });
  const counted = finishMatch(save, { round: season.round, result, side, tactic, chemistry: mine.chem.total }, cat, now);
  const [us, them] = side === "home" ? result.score : [result.score[1], result.score[0]];
  return { save: counted.save, won: us > them };
}

interface Tally { matches: number; wins: number; classiques: number; daily: number; weekly: number }

function openAll(save: Save, cat: Catalog, now: Date): Save {
  if (save.pending.length === 0) return save;
  let next = save;
  for (const p of save.pending) next = openPack(next, p.id, cat, now);
  const built = rebuild(next, cat);
  return isComplete(built.squads.foot) ? built : next;
}

function claimAll(save: Save, cat: Catalog, now: number, tally: Tally): Save {
  let next = save;
  for (const list of ["daily", "weekly"] as const) {
    for (const o of save.objectives?.[list] ?? []) {
      const taken = claim(next, o.id, cat, now);
      if (taken !== next) tally[list]++;
      next = taken;
    }
  }
  return next;
}

function start(seed: number, cat: Catalog, now: number): Save {
  let save: Save = { ...newSave(seed), club: { name: "Racing Albi", short: "ALB", crest, founded: seed } };
  save = buyPack(save, "bienvenue", packRng(save), cat, now);
  for (const p of save.pending) save = openPack(save, p.id, cat, new Date(now));
  save = { ...save, squads: { foot: firstTeam(owned(save, cat), "4-3-3", cat) } };
  return startNextSeason(save, cat, now);
}

/**
 * `objectives: false` plays the same days without ever taking a reward, to measure what they bring. `untilThere` stops
 * following a player who has had both an Élite and an eleven of Or: nothing more they do can change the two curves,
 * which is all it then measures.
 */
export function simulateProgressionDetail(
  players: number, days: number, seed: number, cat: Catalog, { objectives = true, untilThere = false } = {},
): ProgressionDetail {
  const elite = Array<number>(days + 1).fill(0);
  const gold = Array<number>(days + 1).fill(0);
  const divisions = Array.from({ length: days + 1 }, () => [] as number[]);
  const cards = Array.from({ length: days + 1 }, () => [] as number[]);
  const tally: Tally = { matches: 0, wins: 0, classiques: 0, daily: 0, weekly: 0 };
  for (let p = 0; p < players; p++) {
    const own = makeRng(hashSeed("progression", seed, p));
    // Players join on any day of the week.
    const joined = own.int(4, 10);
    const at = (day: number, hour: number, minute = 0) => new Date(2027, 0, joined + day, hour, minute);
    let save = start(own.int(1, 1e9), cat, at(0, 12).getTime());
    let hadElite = hasElite(save, cat);
    let hadGold = allGold(save, cat);
    elite[0]! += hadElite ? 1 : 0;
    gold[0]! += hadGold ? 1 : 0;
    divisions[0]!.push(save.division);
    cards[0]!.push(Object.keys(save.owned).length);
    for (let day = 1; day <= days; day++) {
      if (untilThere && hadElite && hadGold) {
        elite[day]!++;
        gold[day]!++;
        continue;
      }
      const now = at(day - 1, 19);
      save = settleObjectives(save, cat, now);
      save = openAll(claimFreePack(save, packRng(save), cat, now), cat, now);
      for (let m = 0; m < MATCHES_A_DAY; m++) {
        const when = at(day - 1, 19, 3 * m).getTime();
        if (save.season!.done) save = startNextSeason(save, cat, when);
        const played = playMatch(save, cat, when);
        save = played.save;
        tally.matches++;
        tally.wins += played.won ? 1 : 0;
        if (objectives) save = claimAll(save, cat, when, tally);
        while (save.coins >= PACKS.classique.price) {
          save = buyPack(save, "classique", packRng(save), cat, when);
          tally.classiques++;
        }
        save = openAll(save, cat, new Date(when));
        // An opened pack may finish an objective.
        if (objectives) save = claimAll(save, cat, when, tally);
      }
      hadElite ||= hasElite(save, cat);
      hadGold ||= allGold(save, cat);
      elite[day]! += hadElite ? 1 : 0;
      gold[day]! += hadGold ? 1 : 0;
      divisions[day]!.push(save.division);
      cards[day]!.push(Object.keys(save.owned).length);
    }
  }
  const median = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
  return {
    days,
    firstEliteByDay: elite.map((n) => n / players),
    allGoldByDay: gold.map((n) => n / players),
    matches: tally.matches / players,
    winRate: tally.wins / tally.matches,
    classiques: tally.classiques / players,
    dailyDone: tally.daily / players,
    weeklyDone: tally.weekly / players,
    division: divisions.map(median),
    cards: cards.map(median),
  };
}

export function simulateProgression(players: number, days: number, seed: number, cat: Catalog): ProgressionReport {
  const { firstEliteByDay, allGoldByDay } = simulateProgressionDetail(players, days, seed, cat, { untilThere: true });
  return { days, firstEliteByDay, allGoldByDay };
}
