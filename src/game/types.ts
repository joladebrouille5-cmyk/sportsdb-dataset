import type { Ability } from "./abilities";

export type Sport = "foot" | "basket" | "mma" | "catch";
export type Rarity = 0 | 1 | 2 | 3 | 4;
export type StatKey = "VIT" | "TEC" | "PUI";
export type Stats = Record<StatKey, number>;
export type PackKind = "standard" | "sport" | "elite";
export type Level = 0 | 1 | 2;

export interface CardAbility {
  name: string;
  text: string;
}

export interface Card {
  id: number;
  name: string;
  sport: Sport;
  pos: string;
  team: string;
  nat?: string;
  rarity: Rarity;
  /** Overall rating 45-97: base power in a match. */
  note: number;
  /** Energy cost 1-6. */
  cost: number;
  stats: Stats;
  /** As written in the data (null for Communes). */
  ability: CardAbility | null;
  img: string;
  bg?: string;
  /** Real-world record behind the note, ≤ 3 short lines ("2× Ballon d'Or", "Bilan 19-2"). */
  facts?: string[];
  /** Cosmetic, carried over from the v1 build (pipeline/merge_v2.py). */
  pid?: string;
  bio?: string;
  iso?: string;
  badge?: string;
  /** Computed at load from `ability`: what the match engine applies. */
  ab?: Ability;
}

export interface Catalog {
  cards: Card[];
  byId: Map<number, Card>;
  /** bucket[sport|"all"][rarity] -> cards */
  bucket: Record<Sport | "all", Card[][]>;
}

export interface UnopenedPack {
  kind: PackKind;
  sport?: Sport;
}

export interface Save {
  v: 1;
  coins: number;
  dust: number;
  owned: Record<number, number>;
  unopened: UnopenedPack[];
  pityEpic: number;
  pityMythic: number;
  lastDaily: string;
  /** Legacy v1 duel team, unused. */
  team?: number[];
  deck: number[];
  tuto?: boolean;
  /** The "cards were rebalanced" notice (v2 data) has been shown or isn't needed. */
  rebalV2?: boolean;
  /** The "ratings now come from the real record" notice has been shown or isn't needed. */
  rebalV3?: boolean;
  /** Tutorial seen since the rules "note + bonus, places comptées" (players of earlier versions see it once more). */
  tutoV3?: boolean;
  wins: number;
  losses: number;
  /** Career rounds beaten at least once (career.ts). */
  career?: string[];
  /** Today's missions (missions.ts). */
  missions?: Missions;
  /** The "v4" news (fewer places, events, duos, career, missions) has been shown or isn't needed. */
  newsV4?: boolean;
  /** The "the 3 stats count: a VIT terrain plays on VIT" news has been shown or isn't needed. */
  newsV5?: boolean;
}

export interface MissionState {
  id: string;
  sport?: Sport;
  prog: number;
  done: boolean;
}
export interface Missions {
  day: string;
  list: MissionState[];
  /** The pack for all three missions has been given. */
  bonus: boolean;
}
