/**
 * What the camera sees of a batch of events: who touches the ball, where and when, so that each goal and each chance is
 * played before it is told. Pure: the same match is staged the same way at every visit.
 *
 * Times are in milliseconds of play at normal speed, places in metres (see field.ts).
 */
import type { FormationId } from "../../../club/formations";
import type { Rng } from "../../../core/rng";
import type { DecisionEvent } from "../../../match/engine";
import type { FootEvent } from "../../../match/sports/foot/types";
import type { Speed } from "../player";
import { GOAL, LENGTH, WIDTH } from "./field";
import { anchor, turned, type Actor, type Spot, type Team } from "./shape";

export type Told = Exclude<FootEvent, DecisionEvent>;
/** The card on each slot, home then away; null for a player gone and not replaced. */
export type Lineups = [(string | null)[], (string | null)[]];
/**
 * A touch, and how the ball leaves it: carried (« pied »), passed on the ground, lifted, shot, or left on the ground
 * until the next one (« mort »).
 */
export interface Touch { at: number; x: number; y: number; z: number; who: Actor | null; leaves: "pied" | "passe" | "lob" | "tir" | "mort" }
export interface Cue { at: number; event: Told }
/** A player who has to be somewhere without the ball: a tackle, a dive. */
export interface Run extends Spot { at: number; who: Actor }
export interface Play {
  /** How long the batch lasts on screen. The ball goes on for a while after it, for what waits: a decision. */
  ms: number;
  touches: Touch[];
  cues: Cue[];
  runs: Run[];
  /** When a penalty has been given, and the ball is on its spot. */
  spots: { at: number; side: Team }[];
  /** The minute of the match at a few moments, even between them. */
  clock: [at: number, minute: number][];
  /** The teams once it is over. */
  lineups: Lineups;
  /** Where the next batch takes over. */
  last: Touch;
}

export interface Batch {
  events: Told[];
  /** The minutes the batch covers, and how long the engine gives it. */
  from: number;
  to: number;
  ms: number;
  speed: Speed;
  /** The ball where the last batch left it; null for a kick-off. */
  start: Touch | null;
  lineups: Lineups;
  formations: [FormationId, FormationId];
  rng: Rng;
}

/** The least time a line stays on screen before the next one, in real milliseconds. */
export const READ_MS: Record<Speed, number> = { 1: 2_400, 2: 1_900 };
/** What is staged after the end of a batch. */
const SPARE = 2_600;
/** From the foot to the net. */
const SHOT = 360;
const HALFWAY = LENGTH / 2;
const MIDDLE = WIDTH / 2;

const teamOf = (side: "home" | "away"): Team => (side === "home" ? 0 : 1);
const other = (t: Team): Team => (t === 0 ? 1 : 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
/** The time a pass takes. */
const flight = (metres: number) => 300 + metres * 16;

/** What an event needs around its moment: the play that leads to it, and the ball coming back to life after it. */
function needs(e: Told): { lead: number; tail: number } {
  switch (e.t) {
    case "goal": return { lead: e.kind === "penalty" ? 2_400 : 3_000, tail: 2_000 };
    case "chance": return { lead: e.penalty ? 2_400 : 3_000, tail: 1_600 };
    case "card": return { lead: 900, tail: 1_300 };
    case "injury": return { lead: 500, tail: 1_300 };
    case "sub": return { lead: 200, tail: 1_200 };
    case "plan": return { lead: 0, tail: 1_200 };
    // The end of the quarter and the whistles of its end have no play of their own.
    case "phase": return { lead: 0, tail: 0 };
    case "whistle": return { lead: 0, tail: e.kind === "start" ? 900 : 0 };
  }
}

/** When each event is told: at its minute, as long as the one before had its time and its own play has room. */
function schedule({ events, from, to, ms, speed, start }: Batch): { times: number[]; end: number } {
  const read = READ_MS[speed] * speed;
  // The figures of the quarter need no time, and a closing whistle ends the batch.
  const told = events.filter((e) => e.t !== "phase");
  const closing = (e: Told | undefined) => e?.t === "whistle" && e.kind !== "start";
  const played = told.filter((e) => !closing(e));
  const gap = (i: number) => Math.max(read, needs(played[i - 1]!).tail + needs(played[i]!).lead);
  const soonest: number[] = [];
  played.forEach((e, i) => {
    soonest.push(i > 0 ? soonest[i - 1]! + gap(i) : e.t === "whistle" ? 0 : needs(e).lead + (start ? 300 : 1_300));
  });
  const times = played.map((e, i) => {
    const minute = ((e.min - from) / Math.max(1, to - from)) * ms;
    return e.t === "whistle" ? 0 : Math.max(soonest[i]!, minute);
  });
  for (let i = 1; i < played.length; i++) times[i] = Math.max(times[i]!, times[i - 1]! + gap(i));
  // What comes late in the quarter is brought back as far as the others let it be.
  const last = played.at(-1);
  const rest = last ? Math.max(needs(last).tail, closing(told.at(-1)) ? read : read - 400) : 0;
  let limit = ms - rest;
  for (let i = played.length - 1; i >= 0; i--) {
    times[i] = Math.max(soonest[i]!, Math.min(times[i]!, limit));
    if (i > 0) limit = times[i]! - gap(i);
  }
  const end = Math.max(ms, last ? times.at(-1)! + rest : 0);
  const at = new Map<Told, number>(told.map((e, i) => [e, closing(e) ? end : times[i]!]));
  // The figures of a quarter are given with what follows them.
  return { times: events.map((e, i) => at.get(e) ?? at.get(events[i + 1]!) ?? end), end };
}

export function writePlay(batch: Batch): Play {
  const { events, formations, rng } = batch;
  const { times, end: ms } = schedule(batch);
  const lineups: Lineups = [[...batch.lineups[0]], [...batch.lineups[1]]];
  const touches: Touch[] = [];
  const runs: Run[] = [];
  const spots: Play["spots"] = [];
  const phase = events.find((e) => e.t === "phase");
  const between = (lo: number, hi: number) => lo + rng.next() * (hi - lo);

  // --- The path of the ball given by the engine, for the time when nothing is told ---
  const path: Spot[] = [];
  if (phase) {
    for (let i = 0; i < phase.ball.length; i += 2) {
      const x = phase.ball[i]!;
      // A goal, and the centre spot after it, are played by the goal itself.
      if (x === 0 || x === 1) i += 2;
      else path.push({ x: clamp(x, 0.16, 0.84) * LENGTH, y: phase.ball[i + 1]! * WIDTH });
    }
  } else {
    for (let i = 0; i < 4; i++) path.push({ x: between(0.3, 0.7) * LENGTH, y: between(0.15, 0.85) * WIDTH });
  }
  const towards = (at: number): Spot => {
    const k = clamp(at / ms, 0, 0.9999) * (path.length - 1);
    const [a, b] = [path[Math.floor(k)]!, path[Math.ceil(k)]!];
    return { x: a.x + (b.x - a.x) * (k % 1), y: a.y + (b.y - a.y) * (k % 1) };
  };
  const home = 0.5 + 0.3 * (phase?.momentum ?? 0);

  // --- The ball, from one touch to the next ---
  const now = () => touches.at(-1)!;
  const touch = (at: number, spot: Spot, who: Actor | null, leaves: Touch["leaves"], z = 0) => {
    touches.push({ at, x: spot.x, y: spot.y, z, who, leaves });
  };
  const leave = (how: Touch["leaves"]) => void (now().leaves = how);
  const place = (who: Actor, ball: Spot) => anchor(formations[who.side], who, ball);
  const on = (side: Team) => lineups[side].flatMap((id, slot) => (id === null ? [] : [{ side, slot }]));
  /** The player of a side nearest to a spot, once the ball is there. */
  const nearest = (side: Team, spot: Spot, not: number[] = [], keeper = false): Actor => {
    const men = on(side).filter((a) => (keeper || a.slot !== 0) && !not.includes(a.slot));
    return men.reduce((a, b) => (far(place(b, spot), spot) < far(place(a, spot), spot) ? b : a), men[0] ?? { side, slot: 0 });
  };
  /** The ball goes to a player, on the ground or over the others. */
  const give = (at: number, to: Actor, spot: Spot) => {
    const d = far(now(), spot);
    leave(now().leaves === "mort" ? "mort" : now().who?.side === to.side && now().who?.slot === to.slot ? "pied" : d > 32 ? "lob" : "passe");
    touch(at, spot, to, "pied");
  };

  /** Passes in the middle until `end`, where `next` wants the ball for its attack. */
  const keep = (end: number, next?: Team) => {
    for (;;) {
      const cur = now();
      const from: Spot = cur;
      const carried = cur.leaves === "mort" ? 0 : between(260, 620);
      const last = end - cur.at < 2_600;
      const holder = cur.who ?? nearest(rng.chance(home) ? 0 : 1, from);
      const lost = cur.leaves !== "mort" && (next !== undefined && last ? holder.side !== next : rng.chance(0.2 + 0.1 * Math.abs(2 * home - 1)));
      const wished = lost ? (next !== undefined && last ? next : rng.chance(home) ? 0 : 1) : holder.side;
      const aim = towards(cur.at + 900);
      // Not further than a pass: the ball gets there in several.
      const d = far(from, aim);
      const reach = Math.min(1, 24 / Math.max(d, 1));
      const goal = { x: from.x + (aim.x - from.x) * reach, y: from.y + (aim.y - from.y) * reach };
      const men = on(wished).filter((a) => a.slot !== 0 && !(a.side === holder.side && a.slot === holder.slot));
      if (men.length === 0) break;
      const to = rng.weighted(men, (a) => {
        const p = place(a, goal);
        const length = far(p, from);
        return length < 6 || length > 34 ? 0.001 : Math.exp(-far(p, goal) / 7);
      });
      const spot = place(to, goal);
      const step = { x: clamp(from.x + (goal.x - from.x) * 0.12, 3, 102), y: clamp(from.y + (goal.y - from.y) * 0.12, 3, 65) };
      const arrives = cur.at + carried + flight(far(step, spot));
      if (arrives > end) break;
      if (carried) touch(cur.at + carried, step, holder, "passe");
      const jitter = { x: clamp(spot.x + between(-2, 2), 3, 102), y: clamp(spot.y + between(-2, 2), 3, 65) };
      give(arrives, to, jitter);
    }
  };

  const slotOf = (side: Team, id: string, fallback: number): Actor => {
    const slot = lineups[side].indexOf(id);
    return { side, slot: slot < 0 ? fallback : slot };
  };

  /** The moves that end with a shot at `at + SHOT`. Spots are told as the attacking team sees them. */
  const attack = (at: number, side: Team, shooter: Actor, helper: Actor | null, how: "jeu" | "tete" | "loin" | "contre" | "csc"): Spot => {
    const see = (x: number, y: number) => turned(side, { x, y });
    const wing = rng.chance(0.5) ? 1 : -1;
    const strike = at - SHOT;
    const served = how === "csc" ? helper ?? nearest(side, see(90, MIDDLE + wing * 22), [0]) : helper;
    const spot =
      how === "tete" ? see(between(95, 98), MIDDLE + wing * between(-4, 1))
      : how === "loin" ? see(between(76, 81), MIDDLE + wing * between(1, 11))
      : how === "csc" ? see(between(97, 99), MIDDLE + wing * between(0, 4))
      : see(between(88, 94), MIDDLE + wing * between(2, 10));
    const received = how === "tete" || how === "csc" ? strike : strike - between(300, 430);
    if (served) {
      const from =
        how === "tete" || how === "csc" ? see(between(92, 97), MIDDLE + wing * between(22, 28))
        : how === "contre" ? see(between(62, 68), MIDDLE - wing * between(2, 14))
        : see(between(74, 82), MIDDLE - wing * between(3, 15));
      const start = how === "contre" ? see(between(46, 52), MIDDLE - wing * between(6, 16)) : { ...turned(side, from) };
      const wide = how === "contre" ? start : see(start.x - between(9, 14), start.y);
      const passed = received - flight(far(from, spot)) * (how === "tete" || how === "csc" ? 1 : 0.85);
      arrive(passed - between(420, 560), served, wide);
      touch(passed, from, served, how === "tete" || how === "csc" ? "lob" : "passe");
    } else if (how === "contre") {
      // Alone from his own half.
      arrive(received - 900, shooter, see(between(56, 62), MIDDLE - wing * between(2, 14)));
    } else {
      // Another player finds him, whom nobody will name.
      const mate = nearest(side, see(68, MIDDLE - wing * 12), [shooter.slot]);
      const from = see(between(64, 70), MIDDLE - wing * between(6, 14));
      const passed = received - flight(far(from, spot)) * 0.85;
      arrive(passed - 300, mate, from);
      touch(passed, from, mate, "passe");
    }
    const before = see(turned(side, spot).x - (how === "loin" ? 5 : 4), turned(side, spot).y);
    if (received < strike) touch(received, before, shooter, "pied");
    touch(strike, spot, shooter, "tir", how === "tete" ? 2.1 : 0);
    return spot;
  };
  /** The ball gets to a player who starts an attack, with one more pass when it comes from the other end. */
  const arrive = (at: number, who: Actor, spot: Spot) => {
    const d = far(now(), spot);
    const time = at - now().at;
    if (now().leaves !== "mort" && d > 38 && time > 1_100) {
      const mid = { x: (now().x + spot.x) / 2, y: clamp((now().y + spot.y) / 2 + between(-8, 8), 4, 64) };
      give(now().at + time * 0.5, nearest(who.side, mid, [who.slot]), mid);
    }
    give(Math.max(at, now().at + 60), who, spot);
  };

  /** The ball on the spot, everybody waits, then the shot. */
  const penalty = (at: number, side: Team, shooter: Actor): void => {
    const spot = turned(side, { x: 94, y: MIDDLE });
    leave("mort");
    touch(Math.max(at - SHOT - 1_350, now().at + 60), spot, shooter, "mort");
    spots.push({ at: now().at, side });
    touch(at - SHOT, spot, shooter, "tir");
  };

  // --- The batch ---
  if (batch.start) touches.push({ ...batch.start, at: 0 });
  else {
    const side: Team = rng.chance(home) ? 0 : 1;
    const spot = { x: HALFWAY, y: MIDDLE };
    const kicker = nearest(side, turned(side, { x: 60, y: MIDDLE }));
    touch(0, spot, kicker, "mort");
    touch(620, spot, kicker, "passe");
    const back = nearest(side, turned(side, { x: 40, y: 24 }), [kicker.slot]);
    give(620 + 560, back, turned(side, { x: 39, y: 26 }));
  }

  const cues = events.map((event, i): Cue => {
    const at = times[i]!;
    const cue: Cue = { at, event };
    if (event.t === "phase" || event.t === "whistle") return cue;
    const side = teamOf(event.side);
    const rival = other(side);
    const see = (x: number, y: number) => turned(side, { x, y });
    const { lead } = needs(event);

    if (event.t === "goal" || event.t === "chance") {
      const csc = event.t === "goal" && event.kind === "csc";
      const shooter = slotOf(csc ? rival : side, event.t === "goal" ? event.scorer : event.player, 9);
      const onSpot = event.t === "goal" ? event.kind === "penalty" : event.penalty;
      keep(at - lead, side);
      const wing = rng.chance(0.5) ? 1 : -1;
      if (onSpot) penalty(at, side, shooter);
      else {
        const helper = event.t === "goal" && event.assist ? slotOf(side, event.assist, 7) : null;
        const how = event.t === "goal" ? (event.kind as Exclude<typeof event.kind, "penalty">) : rng.pick(["jeu", "jeu", "tete", "loin", "contre"] as const);
        attack(at, side, shooter, how === "tete" && !helper ? nearest(side, see(94, MIDDLE + 24), [shooter.slot]) : helper, how);
      }
      const saver: Actor = { side: rival, slot: 0 };
      if (event.t === "goal") {
        const y = MIDDLE + wing * between(1.8, GOAL.half - 1);
        const z = between(0.3, GOAL.height - 1.1);
        // Over the line when it is told, then in the net.
        touch(at, see(LENGTH + 0.6, y), null, "tir", z);
        touch(at + 120, see(LENGTH + GOAL.depth - 0.5, y), null, "lob", z * 0.8);
        touch(at + 460, see(LENGTH + GOAL.depth - 1.1, y - wing * 0.5), null, "mort");
        runs.push({ at: at + 60, who: saver, ...see(LENGTH - 1.2, MIDDLE + wing * between(0.6, 1.8)) });
        const kicker = nearest(rival, turned(rival, { x: 58, y: MIDDLE }));
        touch(at + 1_150, { x: HALFWAY, y: MIDDLE }, kicker, "mort");
        touch(at + 1_480, { x: HALFWAY, y: MIDDLE }, kicker, "passe");
        give(at + 1_980, nearest(rival, turned(rival, { x: 40, y: 40 }), [kicker.slot]), turned(rival, { x: 39, y: 41 }));
      } else if (event.outcome === "arret") {
        const spot = see(LENGTH - 1.4, MIDDLE + wing * between(1, 3.6));
        runs.push({ at, who: saver, ...spot });
        touch(at, spot, saver, "pied", between(0.4, 2));
        touch(at + 700, see(LENGTH - 5, MIDDLE), saver, "lob");
        const out = nearest(rival, turned(rival, { x: 46, y: 20 }));
        touch(at + 1_560, turned(rival, { x: between(40, 48), y: between(14, 54) }), out, "pied");
      } else if (event.outcome === "poteau") {
        touch(at, see(LENGTH, MIDDLE + wing * GOAL.half), null, "lob", between(0.8, 3));
        const back = nearest(rival, see(88, MIDDLE + wing * 14));
        touch(at + 560, see(between(86, 90), MIDDLE + wing * between(10, 17)), back, "lob");
        touch(at + 1_250, turned(rival, { x: between(36, 44), y: between(14, 54) }), nearest(rival, turned(rival, { x: 40, y: 34 }), [back.slot]), "pied");
      } else if (event.outcome === "a_cote") {
        touch(at, see(LENGTH + 0.4, MIDDLE + wing * between(GOAL.half + 1.2, GOAL.half + 4)), null, "tir", between(0.6, 4.6));
        touch(at + 260, see(LENGTH + 6.5, MIDDLE + wing * between(GOAL.half + 2, GOAL.half + 6)), null, "mort", 0);
        const spot = see(LENGTH - 5.5, MIDDLE + wing * 5);
        touch(at + 800, spot, saver, "mort");
        touch(at + 900, spot, saver, "lob");
        touch(at + 1_760, turned(rival, { x: between(42, 50), y: between(14, 54) }), nearest(rival, turned(rival, { x: 46, y: 34 })), "pied");
      } else {
        const shot = turned(side, now());
        const wall = nearest(rival, see(shot.x + 4, shot.y));
        const spot = see(Math.min(shot.x + 5, 101), shot.y + (MIDDLE - shot.y) * 0.3);
        runs.push({ at: at - 180, who: wall, ...spot });
        touch(at - 180, spot, wall, "lob", 0.8);
        touch(at + 520, see(between(84, 92), MIDDLE + wing * between(20, 27)), nearest(rival, see(88, MIDDLE + wing * 23), [wall.slot]), "passe");
        touch(at + 1_200, turned(rival, { x: between(30, 38), y: between(20, 48) }), nearest(rival, turned(rival, { x: 34, y: 34 }), [wall.slot]), "pied");
      }
      return cue;
    }

    keep(at - (event.t === "card" ? 0 : lead));
    if (event.t === "plan") return cue;
    // The game stops where the ball is; it starts again with a pass, over a tackle for a card.
    const spot: Spot = { x: clamp(now().x, 6, 99), y: clamp(now().y, 5, 63) };
    if (event.t === "card") {
      runs.push({ at: at - 80, who: slotOf(side, event.player, 2), x: spot.x + (side === 0 ? -1.2 : 1.2), y: spot.y + 0.8 });
      const fouled = now().who?.side === rival ? now().who! : nearest(rival, spot);
      if (at - 60 > now().at) touch(at - 60, spot, fouled, "mort");
      else leave("mort");
      touch(at + 900, spot, fouled, "passe");
      if (event.color === "rouge") lineups[side][slotOf(side, event.player, 2).slot] = null;
    } else {
      if (at > now().at) touch(at, spot, now().who, "mort");
      else leave("mort");
      const gone = lineups[side].indexOf(event.t === "sub" ? event.out : event.player);
      // An injured player leaves; the one who comes on for him, in this batch or the next, finds his place empty.
      if (event.t === "sub") lineups[side][gone < 0 ? lineups[side].indexOf(null) : gone] = event.in;
      const again = nearest(rng.chance(home) ? 0 : 1, spot);
      touch(at + 900, spot, again, "passe");
    }
    const taker = now().who!;
    const to = nearest(taker.side, { x: spot.x + (taker.side === 0 ? 10 : -10), y: spot.y > MIDDLE ? spot.y - 14 : spot.y + 14 }, [taker.slot]);
    const next = place(to, spot);
    give(now().at + flight(far(spot, next)), to, next);
    return cue;
  });

  // An event of the 23rd minute is seen when the clock says 22 and a half; a penalty is given as that minute starts.
  const clock: Play["clock"] = [[0, batch.from]];
  const reach = (at: number, minute: number) => {
    if (at > clock.at(-1)![0]) clock.push([at, clamp(minute, clock.at(-1)![1], batch.to)]);
  };
  let given = 0;
  for (const { at, event } of cues) {
    if (spots[given] && spots[given]!.at <= at) reach(spots[given++]!.at, event.min - 0.95);
    if (event.t !== "whistle") reach(at, event.t === "phase" ? event.min : event.min - 0.5);
  }
  if (ms > clock.at(-1)![0]) clock.push([ms, batch.to]);
  else clock.at(-1)![1] = batch.to;

  keep(ms);
  const last: Touch = { ...ballNow(touches, ms) };
  keep(ms + SPARE + 1_200);
  // The ball may stop with the match, never vanish: somebody carries it to the end.
  if (now().at < ms + SPARE) touch(ms + SPARE, { x: now().x, y: now().y }, now().who, "pied");
  return { ms, touches, cues, runs, spots, clock, lineups, last };
}

/** The ball at the end of a batch, as the first touch of the next one. */
function ballNow(touches: Touch[], at: number): Touch {
  const { x, y, by } = ballAt(touches, at);
  return { at: 0, x: clamp(x, 3, LENGTH - 3), y: clamp(y, 3, WIDTH - 3), z: 0, who: by, leaves: "pied" };
}

/** The minute of the match, with its fraction, at a moment of the batch. */
export function minuteAt({ clock }: Pick<Play, "clock">, at: number): number {
  const next = clock.findIndex(([t]) => t > at);
  if (next < 0) return clock.at(-1)![1];
  const [[t0, m0], [t1, m1]] = [clock[Math.max(0, next - 1)]!, clock[next]!];
  return t1 === t0 ? m1 : m0 + (m1 - m0) * clamp((at - t0) / (t1 - t0), 0, 1);
}

/** The ball at a moment: where, how high, who has or had it last, and whether it is at his feet. */
export function ballAt(touches: Touch[], at: number): { x: number; y: number; z: number; by: Actor | null; held: boolean; leaves: Touch["leaves"] } {
  let lo = 0;
  let hi = touches.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (touches[mid]!.at <= at) lo = mid;
    else hi = mid - 1;
  }
  const a = touches[lo]!;
  const b = touches[lo + 1];
  if (!b || a.leaves === "mort") return { x: a.x, y: a.y, z: a.z, by: a.who, held: a.leaves === "pied", leaves: a.leaves };
  const u = clamp((at - a.at) / (b.at - a.at), 0, 1);
  // A pass on the ground slows down; what flies does not.
  const s = a.leaves === "passe" ? u * (1.35 - 0.35 * u) : u;
  const arc = a.leaves === "lob" ? Math.min(8, far(a, b) * 0.17) : a.leaves === "tir" ? Math.min(0.9, far(a, b) * 0.03) : 0;
  return {
    x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, z: a.z + (b.z - a.z) * u + arc * 4 * u * (1 - u),
    by: a.who, held: a.leaves === "pied", leaves: a.leaves,
  };
}

