import {
  cleanClubName, CREST_COLORS, CREST_PATTERNS, CREST_SHAPES, legible, MAX_NAME, monogram, shortName,
  type ClubProfile, type Crest,
} from "../club/crest";
import { FORMATION_IDS } from "../club/formations";
import { emptySquad, type Squad } from "../club/squad";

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
}

export function newSave(now: number): Save {
  return {
    v: SAVE_VERSION,
    createdAt: now,
    coins: 1000,
    owned: {},
    settings: { sfx: 0.8, ambience: 0.5, haptics: true, reduceMotion: false, speed: 1 },
    stats: { matches: 0, wins: 0, goals: 0 },
    club: null,
    squads: { foot: emptySquad() },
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
