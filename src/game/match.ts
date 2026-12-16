import type { Card, Catalog, StatIndex } from "./types";
import type { Rng } from "./rng";
import { shuffle } from "./rng";
import { effectiveStats } from "./cards";
import { ONGOING } from "./abilities";
import { SLOTS, TERRAIN_BY_ID, TERRAINS, type Fx, type Terrain } from "./terrains";

export const TURNS = 6;
export const HAND_START = 3;
export const HAND_MAX = 7;
export const AFFINITY = 2;
export const CLUB = 2;
export const NAT = 1;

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

/** Power given by a stat value: 38 → 2, 51 → 4, 65 → 7, 78 → 9, 91 → 11, 99 → 12. */
export const pw = (stat: number) => Math.max(1, Math.round((stat - 25) / 6));

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const terrainOf = (l: Lane): Terrain => TERRAIN_BY_ID.get(l.tid)!;
const fxOf = (l: Lane): Fx[] => (l.revealed ? terrainOf(l).fx : []);
const has = (l: Lane, k: Fx["k"]) => fxOf(l).some((f) => f.k === k);
export const slotsOf = (l: Lane) => (l.revealed && terrainOf(l).slots) || SLOTS;

/** Stat that counts for this card on this lane (best stat while the terrain is hidden). */
export function statFor(c: Card, l: Lane): number {
  const es = effectiveStats(c);
  const s = l.revealed ? terrainOf(l).stat : 4;
  return s === 4 ? Math.max(...es) : es[s as StatIndex];
}

const sportsCount = (cards: Card[]) => new Set(cards.map((c) => c.sport)).size;

export function unitPower(m: Match, cat: Catalog, li: number, u: Unit): number {
  const lane = m.lanes[li];
  const t = terrainOf(lane);
  const fx = fxOf(lane);
  const c = cat.byId.get(u.id)!;
  const es = effectiveStats(c);
  let p = pw(statFor(c, lane)) + u.mod;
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
    if (f.k === "stat" && es[f.s] >= (f.min ?? 0) && es[f.s] <= (f.max ?? 999)) p += f.d;
    else if (f.k === "cost" && c.cost >= f.min && c.cost <= f.max) p += f.d;
    else if (f.k === "rarity" && c.rarity >= f.min && c.rarity <= f.max) p += f.d;
    else if (f.k === "first" && own[0]?.uid === u.uid) p += f.d;
    else if (f.k === "lateTurn" && u.turn >= f.min) p += f.d;
    else if (f.k === "perSport") p += f.d * (sportsCount([c, ...mates]) - 1);
    else if (f.k === "double" && u.turn === f.turn) double = true;
  }

  if (!has(lane, "noAbility")) {
    const ab = c.ab;
    if (ab && ONGOING.has(ab.k)) {
      if (ab.k === "buteur" && mates.length === 0) p += ab.v;
      if (ab.k === "showman") p += ab.v * enemies.length;
      if (ab.k === "multisport") p += ab.v * (sportsCount([c, ...mates]) - 1);
    }
    for (const o of own) if (o.uid !== u.uid && cat.byId.get(o.id)!.ab?.k === "meneur") p += cat.byId.get(o.id)!.ab!.v;
    for (const e of enemies) if (cat.byId.get(e.id)!.ab?.k === "mur") p -= cat.byId.get(e.id)!.ab!.v;
    m.lanes.forEach((l2) => {
      if (has(l2, "noAbility")) return;
      for (const o of l2.units) {
        if (o.side !== u.side || o.uid === u.uid) continue;
        const oc = cat.byId.get(o.id)!;
        if (oc.ab?.k === "legende") p += oc.ab.v;
        if (oc.ab?.k === "capitaine" && oc.sport === c.sport) p += oc.ab.v;
      }
    });
  }
  return double ? p * 2 : p;
}

export function lanePower(m: Match, cat: Catalog, li: number, side: Side): number {
  const ps = m.lanes[li].units.filter((u) => u.side === side).map((u) => unitPower(m, cat, li, u));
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

export function canPlay(m: Match, cat: Catalog, side: Side, staged: Play[], id: number, li: number): boolean {
  if (m.over) return false;
  if (!m.hand[side].some((h) => h.id === id) || staged.some((p) => p.id === id)) return false;
  if (energyUsed(staged, cat) + cat.byId.get(id)!.cost > m.turn) return false;
  const l = m.lanes[li];
  const t = terrainOf(l);
  if (l.revealed && t.noPlayAfter && m.turn > t.noPlayAfter) return false;
  const n = l.units.filter((u) => u.side === side).length + staged.filter((p) => p.lane === li).length;
  return n < slotsOf(l);
}

function strongest(m: Match, cat: Catalog, li: number, units: Unit[], weakest = false) {
  let best: Unit | undefined, bp = 0;
  for (const u of units) {
    const p = unitPower(m, cat, li, u);
    if (!best || (weakest ? p < bp : p > bp)) [best, bp] = [u, p];
  }
  return best;
}

function onReveal(m: Match, cat: Catalog, li: number, u: Unit) {
  const lane = m.lanes[li];
  const c = cat.byId.get(u.id)!;
  const ab = c.ab;
  if (!ab || ONGOING.has(ab.k) || has(lane, "noAbility")) return;
  const enemies = lane.units.filter((o) => o.side !== u.side);
  const ev = (text: string, kind: Ev["kind"] = "ability") => m.events.push({ side: u.side, uid: u.uid, lane: li, kind, text: `${c.name} · ${ab.name} : ${text}` });
  const name = (x: Unit) => cat.byId.get(x.id)!.name;
  switch (ab.k) {
    case "coupbas": {
      const t = strongest(m, cat, li, enemies);
      if (t) (t.mod -= ab.v), ev(`${name(t)} −${ab.v}`);
      break;
    }
    case "ko":
    case "soumission": {
      const t = strongest(m, cat, li, enemies, ab.k === "ko");
      if (t) (lane.units = lane.units.filter((x) => x !== t)), ev(`${name(t)} est détruit`, "destroy");
      break;
    }
    case "pressing":
      if (enemies.length) enemies.forEach((e) => (e.mod -= ab.v)), ev(`cartes adverses −${ab.v}`);
      break;
    case "recrue": {
      const before = m.hand[u.side].length;
      draw(m, u.side, ab.v);
      if (m.hand[u.side].length > before) ev(`pioche ${m.hand[u.side].length - before}`, "draw");
      break;
    }
    case "remontada":
      if (lanePower(m, cat, li, u.side) < lanePower(m, cat, li, (1 - u.side) as Side)) (u.mod += ab.v), ev(`+${ab.v}`);
      break;
    case "relais":
      m.lanes.forEach((l2, j) => {
        if (j === li) return;
        const t = strongest(m, cat, j, l2.units.filter((o) => o.side === u.side), true);
        if (t) (t.mod += ab.v), ev(`${name(t)} +${ab.v}`);
      });
      break;
    case "coach":
      if (m.hand[u.side].length) m.hand[u.side].forEach((h) => (h.mod += ab.v)), ev(`main +${ab.v}`);
      break;
    case "clutch":
      if (m.turn >= 5) (u.mod += ab.v), ev(`+${ab.v}`);
      break;
    case "icone": {
      const b = pw(statFor(c, lane));
      u.mod += b;
      ev(`+${b}`);
      break;
    }
  }
}

/** Places a side's cards in order (and triggers their "À la pose" abilities when reveal is true). Returns a new match. */
export function applyPlays(m0: Match, cat: Catalog, side: Side, plays: Play[], reveal = true): Match {
  const m = clone(m0);
  for (const p of plays) {
    const hi = m.hand[side].findIndex((h) => h.id === p.id);
    if (hi < 0) continue;
    const [h] = m.hand[side].splice(hi, 1);
    const u: Unit = { uid: m.uid++, id: h.id, side, turn: m.turn, mod: h.mod };
    m.lanes[p.lane].units.push(u);
    m.events.push({ side, uid: u.uid, lane: p.lane, kind: "place", text: cat.byId.get(h.id)!.name });
    if (reveal) onReveal(m, cat, p.lane, u);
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
          if (f.except && effectiveStats(cat.byId.get(u.id)!)[f.except[0]] >= f.except[1]) continue;
          u.mod += f.d;
        }
  if (m.turn >= TURNS) m.over = true;
  else startTurn(m);
  return m;
}
