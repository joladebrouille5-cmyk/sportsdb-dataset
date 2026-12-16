import type { Catalog, Level, Missions, MissionState, Save, Sport } from "./types";
import { axisOf, lanePower, specialty, standing, terrainOf, unitBreakdown, type Match } from "./match";
import { makeRng, shuffle } from "./rng";

/**
 * Daily missions: three a day, the same for the whole day (drawn from the date), progressed at the end of each match.
 * Each one pays coins when done; all three give a Standard pack.
 */
export type MissionId = "win" | "win2" | "play3" | "sport3" | "sweep" | "career" | "big" | "home" | "power" | "hard" | "stat";

export interface MissionDef {
  id: MissionId;
  /** What to do, in the player's words. */
  text: (sport?: Sport) => string;
  target: number;
  coins: number;
  /** Takes a sport, chosen with the day. */
  sport?: boolean;
}

const SPORT_FR: Record<Sport, string> = { foot: "football", basket: "basket", mma: "MMA", catch: "catch" };

export const MISSIONS: MissionDef[] = [
  { id: "win", text: () => "Gagne un match", target: 1, coins: 40 },
  { id: "win2", text: () => "Gagne 2 matchs", target: 2, coins: 70 },
  { id: "play3", text: () => "Joue 3 matchs", target: 3, coins: 50 },
  { id: "sport3", text: (s) => `Pose 3 cartes ${SPORT_FR[s!]} dans un même match`, target: 1, coins: 50, sport: true },
  { id: "sweep", text: () => "Gagne les 3 terrains d'un match", target: 1, coins: 80 },
  { id: "career", text: () => "Gagne une manche de la Carrière", target: 1, coins: 60 },
  { id: "big", text: () => "Pose une carte à 5 énergie ou plus", target: 1, coins: 40 },
  { id: "home", text: () => "Gagne un terrain avec le bonus de sport", target: 1, coins: 50 },
  { id: "power", text: () => "Atteins 220 de puissance sur un terrain", target: 1, coins: 60 },
  { id: "hard", text: () => "Gagne un match contre l'IA Normal ou Difficile", target: 1, coins: 60 },
  { id: "stat", text: () => "Gagne un terrain VIT, TEC ou PUI avec une carte dont c'est la meilleure stat", target: 1, coins: 50 },
];
export const MISSION_BY_ID = new Map(MISSIONS.map((m) => [m.id, m]));
export const MISSIONS_PER_DAY = 3;
export const POWER_GOAL = 220;

/** "2026-12-16" → a seed, so a day always gives the same missions. */
const daySeed = (day: string) => [...day].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

const SPORT_IDS: Sport[] = ["foot", "basket", "mma", "catch"];

export function missionsFor(day: string): Missions {
  const rng = makeRng(daySeed(day));
  // at most one "win" mission a day
  const pool = shuffle(rng, MISSIONS).filter((m, i, all) => !(m.id === "win2" && all.slice(0, i).some((x) => x.id === "win")) && !(m.id === "win" && all.slice(0, i).some((x) => x.id === "win2")));
  const list: MissionState[] = pool.slice(0, MISSIONS_PER_DAY).map((m) => ({ id: m.id, sport: m.sport ? SPORT_IDS[Math.floor(rng() * SPORT_IDS.length)] : undefined, prog: 0, done: false }));
  return { day, list, bonus: false };
}

/** Whether a stored `missions` has the right shape and only missions the game knows (an older or edited save may not). */
export function validMissions(m: unknown): m is Missions {
  const x = m as Missions | null | undefined;
  return (
    !!x && typeof x.day === "string" && typeof x.bonus === "boolean" && Array.isArray(x.list) && x.list.length > 0 &&
    x.list.every((s) => {
      const def = s && MISSION_BY_ID.get(s.id as MissionId);
      return !!def && Number.isFinite(s.prog) && typeof s.done === "boolean" && (!def.sport || SPORT_IDS.includes(s.sport as Sport));
    })
  );
}

/** Today's missions, starting fresh on a new day (or when the stored ones can't be read). */
export function ensureMissions(save: Save, today: string): Save {
  return validMissions(save.missions) && save.missions.day === today ? save : { ...save, missions: missionsFor(today) };
}

export const missionText = (m: MissionState) => MISSION_BY_ID.get(m.id as MissionId)!.text(m.sport);
export const missionDef = (m: MissionState) => MISSION_BY_ID.get(m.id as MissionId)!;

/** What a finished match did, for the missions. */
export interface MatchReport {
  result: "win" | "loss" | "draw";
  level: Level;
  careerWin: boolean;
  lanesWon: number;
  /** Cards of each sport the player put down. */
  placed: Record<Sport, number>;
  bigCard: boolean;
  homeLaneWon: boolean;
  /** A VIT/TEC/PUI terrain won with one of the player's cards whose best stat is the terrain's. */
  statLaneWon: boolean;
  bestLane: number;
}

export function matchReport(m: Match, cat: Catalog, result: MatchReport["result"], level: Level, careerWin: boolean): MatchReport {
  const st = standing(m, cat);
  const placed: Record<Sport, number> = { foot: 0, basket: 0, mma: 0, catch: 0 };
  let bigCard = false, homeLaneWon = false, statLaneWon = false, bestLane = 0;
  m.lanes.forEach((l, li) => {
    const mine = l.units.filter((u) => u.side === 0);
    for (const u of mine) {
      const c = cat.byId.get(u.id)!;
      placed[c.sport]++;
      if (c.cost >= 5) bigCard = true;
    }
    const [a, b] = st.lanes[li];
    bestLane = Math.max(bestLane, lanePower(m, cat, li, 0));
    if (a > b && l.revealed && terrainOf(l).sport && mine.some((u) => unitBreakdown(m, cat, li, u).parts.some((p) => p.label === "sport"))) homeLaneWon = true;
    const axis = axisOf(l);
    if (a > b && axis && mine.some((u) => specialty(cat.byId.get(u.id)!) === axis)) statLaneWon = true;
  });
  return { result, level, careerWin, lanesWon: st.won[0], placed, bigCard, homeLaneWon, statLaneWon, bestLane };
}

/** How much a match moves a mission forward. */
function gain(id: MissionId, r: MatchReport, sport?: Sport): number {
  const win = r.result === "win";
  switch (id) {
    case "win":
    case "win2":
      return win ? 1 : 0;
    case "play3":
      return 1;
    case "sport3":
      return r.placed[sport!] >= 3 ? 1 : 0;
    case "sweep":
      return r.lanesWon === 3 ? 1 : 0;
    case "career":
      return r.careerWin ? 1 : 0;
    case "big":
      return r.bigCard ? 1 : 0;
    case "home":
      return r.homeLaneWon ? 1 : 0;
    case "power":
      return r.bestLane >= POWER_GOAL ? 1 : 0;
    case "hard":
      return win && r.level >= 1 ? 1 : 0;
    case "stat":
      return r.statLaneWon ? 1 : 0;
  }
}

export interface MissionResult {
  save: Save;
  /** Missions completed by this match, with their coins. */
  done: { text: string; coins: number }[];
  /** All three done: a Standard pack was added. */
  pack: boolean;
}

/** Applies a match to today's missions and pays what it completes. */
export function progressMissions(save0: Save, r: MatchReport, today: string): MissionResult {
  const save = ensureMissions(save0, today);
  const ms = save.missions!;
  const done: MissionResult["done"] = [];
  let coins = 0;
  const list = ms.list.map((m) => {
    if (m.done) return m;
    const def = missionDef(m);
    const prog = Math.min(def.target, m.prog + gain(def.id, r, m.sport));
    if (prog >= def.target) {
      done.push({ text: missionText(m), coins: def.coins });
      coins += def.coins;
      return { ...m, prog, done: true };
    }
    return { ...m, prog };
  });
  const pack = !ms.bonus && list.every((m) => m.done);
  return {
    save: {
      ...save,
      coins: save.coins + coins,
      missions: { ...ms, list, bonus: ms.bonus || pack },
      unopened: pack ? [...save.unopened, { kind: "standard" }] : save.unopened,
    },
    done,
    pack,
  };
}
