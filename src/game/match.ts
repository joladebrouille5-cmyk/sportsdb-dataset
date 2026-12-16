import type { Card, Catalog, StatKey } from "./types";
import type { Rng } from "./rng";
import { shuffle } from "./rng";
import { SLOTS, TERRAIN_BY_ID, TERRAINS, type Fx, type Terrain } from "./terrains";

export const TURNS = 6;
export const HAND_START = 3;
export const HAND_MAX = 7;
export const AFFINITY = 2;
export const CLUB = 2;
export const NAT = 1;
/** Base power = note − NOTE_OFFSET (minimum 1): a cost-1 card no longer gives 3× more power per energy than a cost-6 one. */
export const NOTE_OFFSET = 48;
/** Final power of a card is never below this. */
export const MIN_POWER = 1;

export type Side = 0 | 1;
export interface Unit { uid: number; id: number; side: Side; turn: number; mod: number }
export interface Lane { tid: string; revealed: boolean; units: Unit[] }
export interface HandCard { id: number; mod: number }
export interface Play { id: number; lane: number }
export interface Ev { side: Side; uid?: number; lane?: number; kind: "place" | "ability" | "destroy" | "draw"; text: string }
export interface Match {
  turn: number;
  over: boolean;
  lanes: Lane[];
  pile: [number[], number[]];
  hand: [HandCard[], HandCard[]];
  uid: number;
  first: Side;
  events: Ev[];
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const terrainOf = (l: Lane): Terrain => TERRAIN_BY_ID.get(l.tid)!;
const fxOf = (l: Lane): Fx[] => (l.revealed ? terrainOf(l).fx : []);
const has = (l: Lane, k: Fx["k"]) => fxOf(l).some((f) => f.k === k);
export const slotsOf = (l: Lane) => (l.revealed && terrainOf(l).slots) || SLOTS;

/**
 * Bonus from the terrain axis: on a VIT/TEC/PUI terrain a card gains max(0, stat − note),
 * which rewards specialists; "★" terrains (and hidden ones) give no axis bonus.
 */
export function axisBonus(c: Card, axis: StatKey | "★"): number {
  return axis === "★" ? 0 : Math.max(0, Math.round(c.stats[axis] - c.note));
}

/** Power from the note alone: note − NOTE_OFFSET, at least MIN_POWER (note 73 → 25, note 45 → 1). */
export const notePower = (c: Card): number => Math.max(MIN_POWER, c.note - NOTE_OFFSET);

/** Note power + terrain-axis bonus, before modifiers, synergies and abilities. */
export const basePower = (c: Card, l: Lane): number => notePower(c) + (l.revealed ? axisBonus(c, terrainOf(l).stat) : 0);

const sportsCount = (cards: Card[]) => new Set(cards.map((c) => c.sport)).size;

/** Current power of a placed card. `clutch` = false skips Clutch bonuses (used to decide who is losing). */
export function unitPower(m: Match, cat: Catalog, li: number, u: Unit, clutch = true): number {
  const lane = m.lanes[li];
  const t = terrainOf(lane);
  const fx = fxOf(lane);
  const c = cat.byId.get(u.id)!;
  let p = basePower(c, lane) + u.mod;
  if (lane.revealed && t.sport === c.sport) p += AFFINITY;

  const own = lane.units.filter((o) => o.side === u.side);
  const mates = own.filter((o) => o.uid !== u.uid).map((o) => cat.byId.get(o.id)!);
  const enemies = lane.units.filter((o) => o.side !== u.side);
  const clubM = fx.find((f) => f.k === "club")?.m ?? 1;
  const natM = fx.find((f) => f.k === "nat")?.m ?? 1;
  if (mates.some((o) => o.team === c.team)) p += CLUB * clubM;
  if (c.nat && mates.some((o) => o.nat === c.nat)) p += NAT * natM;

  let double = false;
  for (const f of fx) {
    if (f.k === "stat" && c.stats[f.s] >= (f.min ?? 0) && c.stats[f.s] <= (f.max ?? 999)) p += f.d;
    else if (f.k === "cost" && c.cost >= f.min && c.cost <= f.max) p += f.d;
    else if (f.k === "rarity" && c.rarity >= f.min && c.rarity <= f.max) p += f.d;
    else if (f.k === "first" && own[0]?.uid === u.uid) p += f.d;
    else if (f.k === "lateTurn" && u.turn >= f.min) p += f.d;
    else if (f.k === "perSport") p += f.d * (sportsCount([c, ...mates]) - 1);
    else if (f.k === "double" && u.turn === f.turn) double = true;
  }

  if (!has(lane, "noAbility")) {
    const ab = c.ab;
    if (ab) {
      if (ab.k === "regulier" && u.turn <= 2) p += ab.v;
      if (ab.k === "endurant" && m.turn >= TURNS) p += ab.v;
      if (ab.k === "sprinteur" && own[0]?.uid === u.uid) p += ab.v;
      if (ab.k === "clutch" && clutch && lanePower(m, cat, li, u.side, false) < lanePower(m, cat, li, (1 - u.side) as Side, false)) p += ab.v;
    }
    for (const o of own) {
      if (o.uid === u.uid) continue;
      const oa = cat.byId.get(o.id)!.ab;
      if (oa?.k === "meneur") p += oa.v;
      if (oa?.k === "capitaine" && cat.byId.get(o.id)!.sport === c.sport) p += oa.v;
    }
    for (const e of enemies) {
      const ea = cat.byId.get(e.id)!.ab;
      if (ea?.k === "mur") p -= ea.v;
    }
    // Board-wide abilities of your cards (Ballon d'or includes the card itself; Légende: +v here, +w elsewhere).
    m.lanes.forEach((l2, lj) => {
      if (has(l2, "noAbility")) return;
      for (const o of l2.units) {
        if (o.side !== u.side) continue;
        const oa = cat.byId.get(o.id)!.ab;
        if (oa?.k === "ballondor") p += oa.v;
        if (oa?.k === "legende") p += o.uid === u.uid ? oa.v : lj !== li ? (oa.w ?? 0) : 0;
      }
    });
  }
  p = Math.max(MIN_POWER, p);
  return double ? p * 2 : p;
}

export function lanePower(m: Match, cat: Catalog, li: number, side: Side, clutch = true): number {
  const ps = m.lanes[li].units.filter((u) => u.side === side).map((u) => unitPower(m, cat, li, u, clutch));
  if (!ps.length) return 0;
  return has(m.lanes[li], "onlyBest") ? Math.max(...ps) : ps.reduce((a, b) => a + b, 0);
}

export function standing(m: Match, cat: Catalog) {
  const won: [number, number] = [0, 0];
  const total: [number, number] = [0, 0];
  const lanes = m.lanes.map((_, li) => {
    const a = lanePower(m, cat, li, 0), b = lanePower(m, cat, li, 1);
    total[0] += a;
    total[1] += b;
    if (a > b) won[0]++;
    else if (b > a) won[1]++;
    return [a, b] as [number, number];
  });
  return { lanes, won, total };
}

/** 0 or 1 wins, -1 = draw. */
export function winner(m: Match, cat: Catalog): Side | -1 {
  const { won, total } = standing(m, cat);
  if (won[0] !== won[1]) return won[0] > won[1] ? 0 : 1;
  if (total[0] !== total[1]) return total[0] > total[1] ? 0 : 1;
  return -1;
}

function draw(m: Match, side: Side, n = 1) {
  for (let i = 0; i < n; i++) {
    if (!m.pile[side].length || m.hand[side].length >= HAND_MAX) return;
    m.hand[side].push({ id: m.pile[side].shift()!, mod: 0 });
  }
}

function startTurn(m: Match) {
  m.turn++;
  draw(m, 0);
  draw(m, 1);
  if (m.turn <= 3) m.lanes[m.turn - 1].revealed = true;
}

export function newMatch(deck0: number[], deck1: number[], rng: Rng, terrainIds?: string[]): Match {
  const tids = terrainIds ?? shuffle(rng, TERRAINS.map((t) => t.id)).slice(0, 3);
  const m: Match = {
    turn: 0, over: false, uid: 1, first: 0, events: [],
    lanes: tids.map((tid) => ({ tid, revealed: false, units: [] })),
    pile: [shuffle(rng, deck0), shuffle(rng, deck1)],
    hand: [[], []],
  };
  draw(m, 0, HAND_START);
  draw(m, 1, HAND_START);
  startTurn(m);
  return m;
}

export const energyUsed = (plays: Play[], cat: Catalog) => plays.reduce((a, p) => a + cat.byId.get(p.id)!.cost, 0);

/** Why a card can't go on a lane now, or null if it can. */
export type Block = "over" | "notInHand" | "energy" | "closed" | "full";
export function playBlock(m: Match, cat: Catalog, side: Side, staged: Play[], id: number, li: number): Block | null {
  if (m.over) return "over";
  if (!m.hand[side].some((h) => h.id === id) || staged.some((p) => p.id === id)) return "notInHand";
  if (energyUsed(staged, cat) + cat.byId.get(id)!.cost > m.turn) return "energy";
  const l = m.lanes[li];
  const t = terrainOf(l);
  if (l.revealed && t.noPlayAfter && m.turn > t.noPlayAfter) return "closed";
  const n = l.units.filter((u) => u.side === side).length + staged.filter((p) => p.lane === li).length;
  return n < slotsOf(l) ? null : "full";
}

export const canPlay = (m: Match, cat: Catalog, side: Side, staged: Play[], id: number, li: number): boolean =>
  playBlock(m, cat, side, staged, id, li) === null;

/** Places a side's cards in order. Returns a new match. */
export function applyPlays(m0: Match, cat: Catalog, side: Side, plays: Play[]): Match {
  const m = clone(m0);
  for (const p of plays) {
    const hi = m.hand[side].findIndex((h) => h.id === p.id);
    if (hi < 0) continue;
    const [h] = m.hand[side].splice(hi, 1);
    const u: Unit = { uid: m.uid++, id: h.id, side, turn: m.turn, mod: h.mod };
    m.lanes[p.lane].units.push(u);
    m.events.push({ side, uid: u.uid, lane: p.lane, kind: "place", text: cat.byId.get(h.id)!.name });
  }
  return m;
}

/** Who reveals first: the side ahead (lanes won, then total power), else a coin flip. */
export function leader(m: Match, cat: Catalog, rng: Rng): Side {
  const { won, total } = standing(m, cat);
  if (won[0] !== won[1]) return won[0] > won[1] ? 0 : 1;
  if (total[0] !== total[1]) return total[0] > total[1] ? 0 : 1;
  return rng() < 0.5 ? 0 : 1;
}

/** Both sides' hidden plays are revealed; the leader's resolve first. */
export function endTurn(m0: Match, cat: Catalog, plays: [Play[], Play[]], rng: Rng): Match {
  const first = leader(m0, cat, rng);
  let m: Match = { ...clone(m0), events: [], first };
  m = applyPlays(m, cat, first, plays[first]);
  m = applyPlays(m, cat, (1 - first) as Side, plays[1 - first]);
  for (const l of m.lanes)
    for (const f of fxOf(l))
      if (f.k === "eachTurn")
        for (const u of l.units) {
          if (f.except && cat.byId.get(u.id)!.stats[f.except[0]] >= f.except[1]) continue;
          u.mod += f.d;
        }
  if (m.turn >= TURNS) m.over = true;
  else startTurn(m);
  return m;
}
