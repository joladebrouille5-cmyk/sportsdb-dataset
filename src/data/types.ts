export type Sport = "foot" | "basket" | "tennis" | "cyclisme" | "f1" | "combat" | "catch";
/** Bronze, Argent, Or, Élite. */
export type Rarity = 0 | 1 | 2 | 3;
export type FootPos = "G" | "DD" | "DC" | "DG" | "MDC" | "MC" | "MOC" | "AD" | "AG" | "BU";

export interface Card {
  id: string;
  pid: string;
  sport: Sport;
  name: string;
  short: string;
  pos: FootPos;
  note: number;
  rarity: Rarity;
  stats: [number, number, number];
  nation: string;
  club: string;
  league: string;
  born: string | null;
  img: string;
  imgHi: string | null;
  facts: string[];
}

export interface ClubInfo {
  id: string;
  name: string;
  short: string;
  league: string;
  badge: string;
  stadium: string | null;
}

export interface LeagueInfo {
  id: string;
  name: string;
  short: string;
  logo: string;
}

export interface RawCatalog {
  version: string;
  cards: Card[];
  clubs: Record<string, ClubInfo>;
  leagues: Record<string, LeagueInfo>;
  nations: Record<string, string>;
  backdrops: string[];
}

export interface Catalog extends RawCatalog {
  byId: Map<string, Card>;
  byClub: Map<string, Card[]>;
  byPos: Map<FootPos, Card[]>;
  byRarity: Map<Rarity, Card[]>;
}
