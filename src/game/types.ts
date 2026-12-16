import type { Ability } from "./abilities";

export type Sport = "foot" | "basket" | "mma" | "catch";
export type Rarity = 0 | 1 | 2 | 3 | 4;
export type Stats = [number, number, number, number]; // VIT, END, TEC, PUI
export type StatIndex = 0 | 1 | 2 | 3;
export type PackKind = "standard" | "sport" | "elite";
export type Level = 0 | 1 | 2;

export interface Card {
  id: number;
  pid: string;
  name: string;
  sport: Sport;
  pos: string;
  team: string;
  nat?: string;
  rarity: Rarity;
  cost: number;
  stats: Stats;
  img: string;
  bg?: string;
  bio?: string;
  iso?: string;
  badge?: string;
  /** Computed at load (Rare and above). */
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
  wins: number;
  losses: number;
}
