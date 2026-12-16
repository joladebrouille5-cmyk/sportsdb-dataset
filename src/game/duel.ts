import { effectiveStats, statSum } from "./cards";
import { ROUNDS, WINS_NEEDED } from "./constants";
import type { Card, Level, StatIndex } from "./types";

export type Side = "player" | "ai";
export const other = (s: Side): Side => (s === "player" ? "ai" : "player");

/** 1 if a beats b on stat, -1 if b wins; ties broken by sum of effective stats, then 0. */
export function compare(a: Card, b: Card, stat: StatIndex): 1 | -1 | 0 {
  const d = effectiveStats(a)[stat] - effectiveStats(b)[stat];
  if (d) return d > 0 ? 1 : -1;
  const s = statSum(a) - statSum(b);
  return s > 0 ? 1 : s < 0 ? -1 : 0;
}

/** The Joker applies when the non-leader plays a Mythique and the leader does not. */
export const canJoker = (lead: Card, oth: Card) => oth.rarity === 4 && lead.rarity !== 4;

export interface RoundInput {
  lead: Card;
  other: Card;
  leadStat: StatIndex;
  jokerStat?: StatIndex;
  /** Relance by the losing side (only honoured for an Épique that lost, on a different stat). */
  relanceStat?: StatIndex;
}
export interface RoundOutcome {
  winner: "lead" | "other" | "none";
  stat: StatIndex;
  firstWinner: "lead" | "other" | "none";
  firstStat: StatIndex;
  joker: boolean;
  relance: boolean;
}

const w = (r: number) => (r > 0 ? "lead" : r < 0 ? "other" : "none") as RoundOutcome["winner"];

/** Order: reveal on the leader's stat → Joker → compare → Relance of the losing Épique → final compare. */
export function resolveRound(i: RoundInput): RoundOutcome {
  let stat = i.leadStat;
  const joker = i.jokerStat !== undefined && canJoker(i.lead, i.other) && i.jokerStat !== stat;
  if (joker) stat = i.jokerStat!;
  const first = w(compare(i.lead, i.other, stat));
  const out: RoundOutcome = { winner: first, stat, firstWinner: first, firstStat: stat, joker, relance: false };
  if (i.relanceStat !== undefined && first !== "none") {
    const loserCard = first === "lead" ? i.other : i.lead;
    if (loserCard.rarity === 3 && i.relanceStat !== stat) {
      out.relance = true;
      out.stat = i.relanceStat;
      out.winner = w(compare(i.lead, i.other, i.relanceStat));
    }
  }
  return out;
}

/** Whether the loser of a first comparison may use its Relance. */
export function relanceAvailable(st: DuelState, loserSide: Side, loserCard: Card) {
  return loserCard.rarity === 3 && !st.relanceUsed[loserSide];
}

export interface RoundLog {
  leader: Side;
  playerCard: number;
  aiCard: number;
  outcome: RoundOutcome;
  winner: Side | "none";
}

export interface DuelState {
  level: Level;
  hands: Record<Side, number[]>;
  round: number;
  score: Record<Side, number>;
  relanceUsed: Record<Side, boolean>;
  log: RoundLog[];
}

export function startDuel(playerTeam: number[], aiTeam: number[], level: Level): DuelState {
  return {
    level, hands: { player: [...playerTeam], ai: [...aiTeam] }, round: 0,
    score: { player: 0, ai: 0 }, relanceUsed: { player: false, ai: false }, log: [],
  };
}

export const leaderOf = (st: DuelState): Side => (st.round % 2 === 0 ? "player" : "ai");

/** Apply a resolved round: remove played cards, update score, relance flag and log. */
export function applyRound(st: DuelState, playerCard: number, aiCard: number, outcome: RoundOutcome): DuelState {
  const leader = leaderOf(st);
  const winner: Side | "none" = outcome.winner === "none" ? "none" : outcome.winner === "lead" ? leader : other(leader);
  const relanceUsed = { ...st.relanceUsed };
  if (outcome.relance) relanceUsed[outcome.firstWinner === "lead" ? other(leader) : leader] = true;
  const score = { ...st.score };
  if (winner !== "none") score[winner]++;
  return {
    ...st,
    hands: { player: st.hands.player.filter((x) => x !== playerCard), ai: st.hands.ai.filter((x) => x !== aiCard) },
    round: st.round + 1, score, relanceUsed,
    log: [...st.log, { leader, playerCard, aiCard, outcome, winner }],
  };
}

export const isOver = (st: DuelState) => st.score.player >= WINS_NEEDED || st.score.ai >= WINS_NEEDED || st.round >= ROUNDS;

export function duelResult(st: DuelState): "win" | "loss" | "draw" {
  return st.score.player > st.score.ai ? "win" : st.score.player < st.score.ai ? "loss" : "draw";
}
