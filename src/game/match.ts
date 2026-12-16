import type { Card, Catalog, StatKey } from "./types";
import type { Rng } from "./rng";
import { shuffle } from "./rng";
import { SLOTS, TERRAIN_BY_ID, TERRAINS, type Fx, type Terrain } from "./terrains";
import { BLESSURE, CARTON, drawTwists, JEUNES, OLA, PRIME_TIME, TWIST_BY_ID, type Twist } from "./twists";
import { DUO, isDuo, isRival, RIVAL } from "./links";

export const TURNS = 6;
export const HAND_START = 3;
export const HAND_MAX = 7;
/** Athlete on a terrain of their sport. */
export const AFFINITY = 3;
export const CLUB = 2;
export const NAT = 1;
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
  /** Match events, one per turn from turn 2 (twists.ts); announced at the start of their turn. */
  twists: Twist[];
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
export const terrainOf = (l: Lane): Terrain => TERRAIN_BY_ID.get(l.tid)!;
const fxOf = (l: Lane): Fx[] => (l.revealed ? terrainOf(l).fx : []);
const has = (l: Lane, k: Fx["k"]) => fxOf(l).some((f) => f.k === k);
/** Places per side: known from the start, even before the terrain is revealed. */
export const slotsOf = (l: Lane) => terrainOf(l).slots ?? SLOTS;
/** Total places for one side on the three terrains. */
export const capacityOf = (m: Match) => m.lanes.reduce((a, l) => a + slotsOf(l), 0);

/** A card's best stat; ties go to VIT, then TEC, then PUI. */
export const specialty = (c: Card): StatKey => (c.stats.VIT >= c.stats.TEC && c.stats.VIT >= c.stats.PUI ? "VIT" : c.stats.TEC >= c.stats.PUI ? "TEC" : "PUI");

/**
 * The stat a terrain is played on once revealed: on a VIT, TEC or PUI terrain every card plays with that stat instead
 * of its note (a sprinter shines on a speed terrain, a heavyweight on a power one). Undefined on "★" terrains and on
 * terrains not revealed yet: cards play with their note there.
 */
export const axisOf = (l: Lane): StatKey | undefined => {
  const s = terrainOf(l).stat;
  return l.revealed && s !== "★" ? s : undefined;
};

/** What a card's power starts from on a lane: its stat on the terrain's axis ("VIT 94"), else its note ("Note 97"). */
export function baseOf(c: Card, l: Lane): Part {
  const k = axisOf(l);
  return k ? { label: k, v: c.stats[k] } : { label: "Note", v: c.note };
}

const sportsCount = (cards: Card[]) => new Set(cards.map((c) => c.sport)).size;

/** The event of the current turn (announced at its start), if any. */
export const twistNow = (m: Match): Twist | undefined => m.twists.find((t) => t.turn === m.turn);
/** Events announced so far (this turn included). */
export const twistsSoFar = (m: Match): Twist[] => m.twists.filter((t) => t.turn <= m.turn);

/** Energy of a side this turn: the turn number, +1 with "Temps additionnel" or a "Remontada" for that side. */
export function energyOf(m: Match, side: Side): number {
  const t = twistNow(m);
  return m.turn + (t && (t.id === "additionnel" || (t.id === "remontada" && t.side === side)) ? 1 : 0);
}

/** One line of a card's power: the base ("VIT", "TEC", "PUI" or "Note"), then "sport", "terrain", "club", "pays", "duo", "rivalité", an event or an ability name. */
export interface Part { label: string; v: number }
export interface Breakdown { parts: Part[]; total: number; double: boolean }

/**
 * Power of a placed card, itemised: its base (the terrain's stat, or the note on a "★" or hidden terrain), then every
 * bonus with what gives it. The total is the sum of the parts (at least MIN_POWER), doubled on a Finale terrain;
 * unitPower returns that same total, so what the player reads is exactly what counts. `clutch` = false skips Clutch
 * bonuses (used to decide who is losing).
 */
export function unitBreakdown(m: Match, cat: Catalog, li: number, u: Unit, clutch = true): Breakdown {
  const lane = m.lanes[li];
  const t = terrainOf(lane);
  const fx = fxOf(lane);
  const c = cat.byId.get(u.id)!;
  const parts: Part[] = [baseOf(c, lane)];
  const add = (label: string, v: number) => {
    if (!v) return;
    const p = parts.find((x) => x.label === label);
    if (p) p.v += v;
    else parts.push({ label, v });
  };
  if (lane.revealed && t.sport === c.sport) add("sport", AFFINITY);
  add("terrain", u.mod);

  const own = lane.units.filter((o) => o.side === u.side);
  const mates = own.filter((o) => o.uid !== u.uid).map((o) => cat.byId.get(o.id)!);
  const enemies = lane.units.filter((o) => o.side !== u.side);
  const clubM = fx.find((f) => f.k === "club")?.m ?? 1;
  const natM = fx.find((f) => f.k === "nat")?.m ?? 1;
  if (mates.some((o) => o.team === c.team)) add("club", CLUB * clubM);
  if (c.nat && mates.some((o) => o.nat === c.nat)) add("pays", NAT * natM);
  for (const o of mates) if (isDuo(c.id, o.id)) add("duo", DUO);
  if (enemies.some((e) => e.turn < u.turn && isRival(c.id, e.id))) add("rivalité", RIVAL);

  for (const tw of twistsSoFar(m)) {
    const nm = TWIST_BY_ID.get(tw.id)!.name;
    const here = tw.lane === li;
    if (tw.id === "ola" && here && u.turn === tw.turn) add(nm, OLA);
    else if (tw.id === "primetime" && u.turn === tw.turn && c.cost >= 5) add(nm, PRIME_TIME);
    else if (tw.id === "jeunes" && u.turn === tw.turn && c.rarity === 0) add(nm, JEUNES);
    else if (tw.id === "blessure" && here && u.turn < tw.turn) add(nm, -BLESSURE);
    else if (tw.id === "carton" && here) {
      // the best note of the camp on this terrain (first placed on a tie)
      const top = own.reduce((a, o) => (cat.byId.get(o.id)!.note > cat.byId.get(a.id)!.note ? o : a));
      if (top.uid === u.uid) add(nm, -CARTON);
    }
  }

  let double = false;
  for (const f of fx) {
    if (f.k === "stat" && c.stats[f.s] >= (f.min ?? 0) && c.stats[f.s] <= (f.max ?? 999)) add("terrain", f.d);
    else if (f.k === "cost" && c.cost >= f.min && c.cost <= f.max) add("terrain", f.d);
    else if (f.k === "rarity" && c.rarity >= f.min && c.rarity <= f.max) add("terrain", f.d);
    else if (f.k === "first" && own[0]?.uid === u.uid) add("terrain", f.d);
    else if (f.k === "lateTurn" && u.turn >= f.min) add("terrain", f.d);
    else if (f.k === "perSport") add("terrain", f.d * (sportsCount([c, ...mates]) - 1));
    else if (f.k === "double" && u.turn === f.turn) double = true;
  }

  if (!has(lane, "noAbility")) {
    const ab = c.ab;
    const name = (x: Card) => x.ability?.name ?? "capacité";
    if (ab) {
      if (ab.k === "regulier" && u.turn <= 2) add(name(c), ab.v);
      if (ab.k === "endurant" && m.turn >= TURNS) add(name(c), ab.v);
      if (ab.k === "sprinteur" && own[0]?.uid === u.uid) add(name(c), ab.v);
      if (ab.k === "clutch" && clutch && lanePower(m, cat, li, u.side, false) < lanePower(m, cat, li, (1 - u.side) as Side, false)) add(name(c), ab.v);
    }
    for (const o of own) {
      if (o.uid === u.uid) continue;
      const oc = cat.byId.get(o.id)!;
      if (oc.ab?.k === "meneur") add(name(oc), oc.ab.v);
      if (oc.ab?.k === "capitaine" && oc.sport === c.sport) add(name(oc), oc.ab.v);
    }
    for (const e of enemies) {
      const ec = cat.byId.get(e.id)!;
      if (ec.ab?.k === "mur") add(`${name(ec)} adverse`, -ec.ab.v);
    }
    // Board-wide abilities of your cards (Ballon d'or includes the card itself; Légende: +v here, +w elsewhere).
    m.lanes.forEach((l2, lj) => {
      if (has(l2, "noAbility")) return;
      for (const o of l2.units) {
        if (o.side !== u.side) continue;
        const oc = cat.byId.get(o.id)!;
        if (oc.ab?.k === "ballondor") add(name(oc), oc.ab.v);
        if (oc.ab?.k === "legende") add(name(oc), o.uid === u.uid ? oc.ab.v : lj !== li ? (oc.ab.w ?? 0) : 0);
      }
    });
  }
  const sum = Math.max(MIN_POWER, parts.reduce((a, p) => a + p.v, 0));
  return { parts, total: double ? sum * 2 : sum, double };
}

/** Current power of a placed card (see unitBreakdown). */
export const unitPower = (m: Match, cat: Catalog, li: number, u: Unit, clutch = true): number => unitBreakdown(m, cat, li, u, clutch).total;

/** "VIT 94 +3 sport +2 club = 99", "Note 54 +2 terrain = 56" (Finale: "… = 62 ×2 = 124"). */
export function breakdownText(b: Breakdown): string {
  const [base, ...rest] = b.parts;
  const sum = b.double ? b.total / 2 : b.total;
  const body = [`${base.label} ${base.v}`, ...rest.map((p) => `${p.v > 0 ? "+" : "−"}${Math.abs(p.v)} ${p.label}`)].join(" ");
  return `${body} = ${sum}${b.double ? ` ×2 = ${b.total}` : ""}`;
}

/**
 * Power a card from the hand would have on a lane if played now (after the staged plays), itemised.
 * null when the terrain is hidden: its rule is unknown, so no number is promised.
 */
export function previewBreakdown(m: Match, cat: Catalog, side: Side, staged: Play[], id: number, li: number): Breakdown | null {
  if (!m.lanes[li].revealed) return null;
  const x = applyPlays(m, cat, side, [...staged, { id, lane: li }]);
  const u = x.lanes[li].units.find((v) => v.id === id && v.side === side)!;
  return unitBreakdown(x, cat, li, u);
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

function startTurn(m: Match, cat?: Catalog) {
  m.turn++;
  draw(m, 0);
  draw(m, 1);
  if (m.turn <= 3) m.lanes[m.turn - 1].revealed = true;
  const t = twistNow(m);
  if (t?.id === "mercato") {
    draw(m, 0);
    draw(m, 1);
  }
  if (t?.id === "remontada" && cat) {
    const { won } = standing(m, cat);
    if (won[0] !== won[1]) t.side = won[0] < won[1] ? 0 : 1;
  }
}

export function newMatch(deck0: number[], deck1: number[], rng: Rng, terrainIds?: string[]): Match {
  const tids = terrainIds ?? shuffle(rng, TERRAINS.map((t) => t.id)).slice(0, 3);
  const m: Match = {
    turn: 0, over: false, uid: 1, first: 0, events: [], twists: drawTwists(rng, TURNS),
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
  if (energyUsed(staged, cat) + cat.byId.get(id)!.cost > energyOf(m, side)) return "energy";
  const l = m.lanes[li];
  const t = terrainOf(l);
  if (l.revealed && t.noPlayAfter && m.turn > t.noPlayAfter) return "closed";
  const tw = twistNow(m);
  if (tw?.id === "panne" && tw.lane === li) return "closed";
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
  else startTurn(m, cat);
  return m;
}
