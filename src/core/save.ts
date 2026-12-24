import {
  cleanClubName, CREST_COLORS, CREST_PATTERNS, CREST_SHAPES, legible, MAX_NAME, monogram, shortName,
  type ClubProfile, type Crest,
} from "../club/crest";
import { FORMATION_IDS } from "../club/formations";
import { emptySquad, isComplete, type Squad } from "../club/squad";
import { PACKS, type PackId, type PendingPack } from "../economy/packs";
import { TACTICS } from "../match/sports/foot/tactics";
import type { TacticId } from "../match/sports/foot/types";
import type { MercatoOffer, MercatoState } from "../economy/mercato";
import type { AiClub } from "../modes/aiclubs";
import {
  DAILY_COUNT, labelOf, OBJECTIVE_KINDS, WEEKLY_COUNT, SCORER_NATIONS, type Objective, type ObjectivesState,
} from "../modes/objectives";
import type { Fixture, SeasonState } from "../modes/season";

export const SAVE_VERSION = 1;

export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaveError";
  }
}

export interface Settings { sfx: number; ambience: number; haptics: boolean; reduceMotion: boolean; speed: 1 | 2 }
export interface Save {
  v: number;
  createdAt: number;
  coins: number;
  owned: Record<string, { at: number; seen: boolean }>;
  settings: Settings;
  stats: { matches: number; wins: number; goals: number };
  /** Null until the player has founded one. */
  club: ClubProfile | null;
  /** One team per sport. */
  squads: { foot: Squad };
  economy: {
    /** Classiques bought in a row without an Élite. */
    pity: number;
    /** Day of the last free pack, as YYYY-MM-DD. */
    freePackDay: string | null;
    /** Packs bought or claimed since the start: numbers the packs and seeds their draws. */
    opened: number;
  };
  /** Packs paid for and not yet revealed. */
  pending: PendingPack[];
  /** From 10, where a club starts, to 1. */
  division: number;
  /** Null until the first season is drawn. */
  season: SeasonState | null;
  /** Null until the club has players. */
  objectives: ObjectivesState | null;
  /** The offers of the day; null until first drawn. */
  mercato: MercatoState | null;
  /** What is shown once only and has been: the coach marks, the warning about a save that could not be read. */
  seen: string[];
}

export function newSave(now: number): Save {
  return {
    v: SAVE_VERSION,
    createdAt: now,
    coins: 1000,
    owned: {},
    settings: { sfx: 0.8, ambience: 0.8, haptics: true, reduceMotion: false, speed: 1 },
    stats: { matches: 0, wins: 0, goals: 0 },
    club: null,
    squads: { foot: emptySquad() },
    economy: { pity: 0, freePackDay: null, opened: 0 },
    pending: [],
    division: 10,
    season: null,
    objectives: null,
    mercato: null,
    seen: [],
  };
}

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

const unit = (x: unknown, dflt: number): number => (isNum(x) ? Math.min(1, Math.max(0, x)) : dflt);
const bool = (x: unknown, dflt: boolean): boolean => (typeof x === "boolean" ? x : dflt);
const count = (x: unknown, dflt: number): number => (isNum(x) ? Math.max(0, Math.round(x)) : dflt);

function repairOwned(x: unknown): Save["owned"] {
  const out: Save["owned"] = {};
  if (!isObj(x)) return out;
  for (const [id, e] of Object.entries(x)) {
    if (isObj(e) && isNum(e.at)) out[id] = { at: e.at, seen: e.seen === true };
  }
  return out;
}

const oneOf = <T>(x: unknown, all: readonly T[], dflt: T): T => (all.includes(x as T) ? (x as T) : dflt);

function repairCrest(x: unknown, name: string): Crest {
  const c = isObj(x) ? x : {};
  const mono = typeof c.mono === "string" ? [...c.mono].slice(0, 3).join("") : "";
  return legible({
    shape: oneOf(c.shape, CREST_SHAPES, "ecu"),
    pattern: oneOf(c.pattern, CREST_PATTERNS, "uni"),
    c1: oneOf(c.c1, CREST_COLORS, "#0b4f30"),
    c2: oneOf(c.c2, CREST_COLORS, "#f7f5f0"),
    c3: oneOf(c.c3, CREST_COLORS, "#f7f5f0"),
    mono: mono || monogram(name),
    stars: oneOf(c.stars, [0, 1, 2, 3] as const, 0),
  });
}

/** A club without a name is no club: the player founds it again. */
function repairClub(x: unknown, createdAt: number): ClubProfile | null {
  if (!isObj(x) || typeof x.name !== "string") return null;
  const name = [...cleanClubName(x.name)].slice(0, MAX_NAME).join("").trim();
  if (!name) return null;
  return {
    name,
    short: typeof x.short === "string" && /^[A-Z0-9]{3}$/.test(x.short) ? x.short : shortName(name),
    crest: repairCrest(x.crest, name),
    founded: isNum(x.founded) ? x.founded : createdAt,
  };
}

/** Unknown formation: 4-3-3. The lists get their 11 and 5 places; a card keeps its first place only. */
function repairSquad(x: unknown): Squad {
  const s = isObj(x) ? x : {};
  const empty = emptySquad(oneOf(s.formation, FORMATION_IDS, "4-3-3"));
  const seen = new Set<string>();
  const places = (list: unknown, blank: (string | null)[]) =>
    blank.map((_, i) => {
      const id: unknown = Array.isArray(list) ? list[i] : null;
      if (typeof id !== "string" || id === "" || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
  return { formation: empty.formation, xi: places(s.xi, empty.xi), bench: places(s.bench, empty.bench) };
}

const PACK_IDS = Object.keys(PACKS) as PackId[];

/**
 * A pack without an id, a known type or a card is dropped; its date and its best card are made up if
 * need be. Ids stay unique.
 */
function repairPending(x: unknown, createdAt: number): PendingPack[] {
  const out: PendingPack[] = [];
  if (!Array.isArray(x)) return out;
  for (const p of x as unknown[]) {
    if (!isObj(p) || typeof p.id !== "string" || p.id === "" || !PACK_IDS.includes(p.pack as PackId)) continue;
    if (!Array.isArray(p.cards) || out.some((q) => q.id === p.id)) continue;
    const cards = [...new Set((p.cards as unknown[]).filter((c): c is string => typeof c === "string" && c !== ""))];
    if (cards.length === 0) continue;
    const best = cards.includes(p.best as string) ? (p.best as string) : cards[0]!;
    out.push({ id: p.id, pack: p.pack as PackId, cards, best, at: isNum(p.at) ? p.at : createdAt });
  }
  return out;
}

/** The count never falls below the number of a pack still pending, so that no id comes back. */
function repairEconomy(x: unknown, pending: PendingPack[]): Save["economy"] {
  const e = isObj(x) ? x : {};
  const numbers = pending.map((p) => Number(/-(\d+)$/.exec(p.id)?.[1] ?? 0));
  return {
    pity: count(e.pity, 0),
    freePackDay: typeof e.freePackDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e.freePackDay) ? e.freePackDay : null,
    opened: Math.max(count(e.opened, 0), ...numbers),
  };
}

const whole = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const word = (x: unknown): x is string => typeof x === "string" && x !== "";

const TACTIC_IDS = Object.keys(TACTICS) as TacticId[];

/** A rival without an id, a name or a full eleven cannot be played: null. */
function repairRival(x: unknown): AiClub | null {
  if (!isObj(x) || !word(x.id) || x.id === "user" || !word(x.name)) return null;
  const squad = repairSquad(x.squad);
  if (!isComplete(squad)) return null;
  return {
    id: x.id,
    name: x.name,
    short: word(x.short) ? x.short : shortName(x.name),
    crest: repairCrest(x.crest, x.name),
    squad,
    note: count(x.note, 60),
    star: word(x.star) ? x.star : squad.xi[0]!,
    style: oneOf(x.style, TACTIC_IDS, "equilibre"),
  };
}

function repairFixture(x: unknown, ids: ReadonlySet<string>): Fixture | null {
  if (!isObj(x) || !whole(x.round, 1, 10)) return null;
  const { home, away, score } = x;
  if (!word(home) || !word(away) || home === away || !ids.has(home) || !ids.has(away)) return null;
  if (score !== null && !(Array.isArray(score) && score.length === 2 && score.every((g) => whole(g, 0, 99)))) return null;
  return { round: x.round, home, away, score: score as [number, number] | null };
}

/**
 * A season is one piece: a club or a match that cannot be read, or a round without the player's one match, and the whole
 * season is dropped, to be drawn again. The rest of the save stays. The round to play and the end of the season are read
 * from the scores, so that neither can block the season or have a match paid twice.
 */
function repairSeason(x: unknown): SeasonState | null {
  if (!isObj(x) || !whole(x.number, 1, Number.MAX_SAFE_INTEGER) || !whole(x.division, 1, 10) || !isNum(x.seed)) return null;
  if (!whole(x.round, 1, 10) || !Array.isArray(x.clubs) || !Array.isArray(x.fixtures)) return null;
  const clubs = (x.clubs as unknown[]).map(repairRival).filter((c): c is AiClub => c !== null);
  const ids = new Set(["user", ...clubs.map((c) => c.id)]);
  const fixtures = (x.fixtures as unknown[]).map((f) => repairFixture(f, ids)).filter((f): f is Fixture => f !== null);
  if (x.clubs.length !== 5 || ids.size !== 6 || x.fixtures.length !== 30 || fixtures.length !== 30) return null;
  const mine = Array.from({ length: 10 }, (_, r) => fixtures.filter((f) => f.round === r + 1 && (f.home === "user" || f.away === "user")));
  if (mine.some((round) => round.length !== 1)) return null;
  const next = mine.findIndex(([f]) => f!.score === null);
  return {
    number: x.number,
    division: x.division,
    seed: x.seed,
    userName: typeof x.userName === "string" ? x.userName : "",
    clubs,
    fixtures,
    round: next < 0 ? 10 : next + 1,
    done: next < 0,
  };
}

const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

/** What the objective asks for must still be something the game knows. */
function knownParam(kind: Objective["kind"], param: unknown): boolean {
  if (kind === "tactique") return TACTIC_IDS.includes(param as TacticId);
  if (kind === "buteur_nation") return typeof param === "string" && Object.hasOwn(SCORER_NATIONS, param);
  if (kind === "collectif") return typeof param === "string" && /^\d{1,3}$/.test(param);
  return param === null;
}

/** Null for an objective that cannot be read. Its words are written again from what it asks. */
function repairObjective(x: unknown): Objective | null {
  if (!isObj(x) || !word(x.id) || !OBJECTIVE_KINDS.includes(x.kind as Objective["kind"])) return null;
  const kind = x.kind as Objective["kind"];
  if (!whole(x.target, 1, 999) || !knownParam(kind, x.param)) return null;
  const param = x.param as string | null;
  const reward = isObj(x.reward) ? x.reward : {};
  return {
    id: x.id,
    kind,
    target: x.target,
    param,
    progress: Math.min(x.target, count(x.progress, 0)),
    reward: { coins: count(reward.coins, 0), pack: PACK_IDS.includes(reward.pack as PackId) ? (reward.pack as PackId) : null },
    label: labelOf(kind, x.target, param),
    claimed: x.claimed === true,
  };
}

/**
 * A list that is not whole (cut short, or with an objective that cannot be read) is drawn again: its day or week is set
 * before every date, so that the next settling replaces it and leaves the other list alone.
 */
function repairObjectives(x: unknown): ObjectivesState | null {
  if (!isObj(x) || !isDay(x.day) || typeof x.week !== "string" || !/^\d{4}-W\d{2}$/.test(x.week)) return null;
  const list = (raw: unknown, size: number): Objective[] | null => {
    if (!Array.isArray(raw) || raw.length !== size) return null;
    const read = (raw as unknown[]).map(repairObjective);
    return read.every((o) => o !== null) ? (read as Objective[]) : null;
  };
  const daily = list(x.daily, DAILY_COUNT);
  const weekly = list(x.weekly, WEEKLY_COUNT);
  if (!daily && !weekly) return null;
  return {
    day: daily ? x.day : "0000-00-00", week: weekly ? x.week : "0000-W00", daily: daily ?? [], weekly: weekly ?? [],
  };
}

function repairMercato(x: unknown): MercatoState | null {
  if (!isObj(x) || !isDay(x.day) || !Array.isArray(x.offers)) return null;
  const offers: MercatoOffer[] = [];
  for (const o of x.offers as unknown[]) {
    if (!isObj(o) || !word(o.cardId) || !whole(o.price, 0, Number.MAX_SAFE_INTEGER)) return null;
    offers.push({ cardId: o.cardId, price: o.price, sold: o.sold === true });
  }
  return { day: x.day, offers };
}

const repairSeen = (x: unknown): string[] => (Array.isArray(x) ? [...new Set((x as unknown[]).filter(word))] : []);

/**
 * Rebuilds a save from the known fields only, repairing each one on its own.
 * A new field of `Save` is added here next to its default in `newSave`.
 */
export function migrate(raw: unknown): Save {
  if (!isObj(raw)) throw new SaveError("Sauvegarde illisible.");
  if (!isNum(raw.v)) throw new SaveError("Version de sauvegarde absente.");
  if (raw.v > SAVE_VERSION) throw new SaveError("Cette sauvegarde vient d'une version plus récente de l'appli.");
  const d = newSave(Date.now());
  const st = isObj(raw.settings) ? raw.settings : {};
  const stats = isObj(raw.stats) ? raw.stats : {};
  const createdAt = isNum(raw.createdAt) ? raw.createdAt : d.createdAt;
  const pending = repairPending(raw.pending, createdAt);
  const season = repairSeason(raw.season);
  return {
    v: SAVE_VERSION,
    createdAt,
    coins: count(raw.coins, d.coins),
    owned: repairOwned(raw.owned),
    settings: {
      sfx: unit(st.sfx, d.settings.sfx),
      ambience: unit(st.ambience, d.settings.ambience),
      haptics: bool(st.haptics, d.settings.haptics),
      reduceMotion: bool(st.reduceMotion, d.settings.reduceMotion),
      speed: st.speed === 2 ? 2 : 1,
    },
    stats: {
      matches: count(stats.matches, 0),
      wins: count(stats.wins, 0),
      goals: count(stats.goals, 0),
    },
    club: repairClub(raw.club, createdAt),
    squads: { foot: repairSquad(isObj(raw.squads) ? raw.squads.foot : undefined) },
    economy: repairEconomy(raw.economy, pending),
    pending,
    division: isNum(raw.division) ? Math.min(10, Math.max(1, Math.round(raw.division))) : (season?.division ?? d.division),
    season,
    objectives: repairObjectives(raw.objectives),
    mercato: repairMercato(raw.mercato),
    seen: repairSeen(raw.seen),
  };
}

/** 32-bit FNV-1a over the UTF-8 bytes. */
function checksum(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** Base64 of UTF-8 text: checksum, a newline, then the save's JSON. */
export function exportSave(s: Save): string {
  const enc = new TextEncoder();
  const json = JSON.stringify(s);
  return toBase64(enc.encode(`${checksum(enc.encode(json))}\n${json}`));
}

export function importSave(text: string): Save {
  let decoded: string;
  try {
    const bin = atob(text.trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new SaveError("Texte de sauvegarde abîmé.");
  }
  const nl = decoded.indexOf("\n");
  const json = decoded.slice(nl + 1);
  if (nl < 0 || decoded.slice(0, nl) !== checksum(new TextEncoder().encode(json))) {
    throw new SaveError("Somme de contrôle incorrecte.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new SaveError("Sauvegarde illisible.");
  }
  return migrate(parsed);
}
