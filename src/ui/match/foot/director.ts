/**
 * What runs the picture of the match, thirty or sixty times a second: the ball follows the script, the players run to
 * their next touch or keep their place in the block, the camera follows. Pure state: draw.ts shows it.
 */
import type { FormationId } from "../../../club/formations";
import type { Rng } from "../../../core/rng";
import type { Speed } from "../player";
import { LENGTH, WIDTH } from "./field";
import { ballAt, minuteAt, writePlay, type Lineups, type Play, type Told, type Touch } from "./script";
import { anchor, turned, type Actor, type Spot, type Team } from "./shape";

export type Gesture = "kick" | "cheer" | "leap" | "down" | "dive" | "bow";
export interface Figure extends Spot {
  id: string;
  who: Actor;
  vx: number;
  vy: number;
  facing: 1 | -1;
  /** How far in his stride, from 0 to 1. */
  stride: number;
  gesture: Gesture | null;
  /** 0 off the pitch, 1 on it: a player who leaves or comes on. */
  shown: number;
  leaving: boolean;
}
export type Ball = ReturnType<typeof ballAt>;

interface Options {
  lineups: Lineups;
  formations: [FormationId, FormationId];
  rng: Rng;
  /** With fewer animations, the camera stays wide and nobody jumps. */
  still: boolean;
}
export interface Orders { events: Told[]; from: number; to: number; ms: number; speed: Speed }

const MIDDLE = WIDTH / 2;
const CENTRE: Spot = { x: LENGTH / 2, y: MIDDLE };
/** Where the players come on and leave: the halfway line, near touchline. */
const DOOR: Spot = { x: LENGTH / 2, y: WIDTH + 4 };
/** Once the net has moved, the match waits for the celebration. */
const IN_NET = 470;
const KICK_OFF = 1_150;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const same = (a: Actor | null | undefined, b: Actor) => a?.side === b.side && a.slot === b.slot;

export class Director {
  figures: Figure[] = [];
  ball: Ball = { ...CENTRE, z: 0, by: null, held: false, leaves: "mort" };
  camera = { x: LENGTH / 2, zoom: 1, fx: LENGTH / 2, fy: MIDDLE };
  /** How fast time goes: the speed chosen, or nearly nothing while a decision is taken. */
  rate = 1;
  /** Told that an event has just been seen; answers how long the match waits for it, in real milliseconds. */
  onCue: (event: Told) => number | void = () => {};
  /** The ball is on the penalty spot, in front of the player who takes it. */
  onSpot: (side: Team, taker: string | null, min: number) => void = () => {};
  /** The picture has just changed at once, back to the centre circle. */
  onCut: () => void = () => {};
  /** The goal that has just been scored, while everybody runs to the scorer. */
  joy: { side: Team; scorer: Actor | null; since: number; end: 0 | 1 } | null = null;
  /** The batch has been played; the ball goes on for what waits. */
  over = true;

  private script: Play | null = null;
  private at = 0;
  private cue = 0;
  private spot = 0;
  /** Real time left before the match goes on, and whether it goes on from the centre circle. */
  private hold = { ms: 0, cut: false };
  private ended: (() => void) | null = null;
  private lineups: Lineups;
  private started = false;
  /** The minute the last batch ends on. */
  private reached = 0;
  /** A goal or a missed penalty has been told: what the match waits for once the net has moved. */
  private waiting: { ms: number; from: number; cut: boolean } | null = null;
  /** Real seconds since the start, for what breathes. */
  private life = 0;

  constructor(private readonly options: Options) {
    this.lineups = options.lineups;
    this.line();
  }

  /** Plays a batch; ends when all of it has been seen. */
  play(orders: Orders): Promise<void> {
    const { formations, rng } = this.options;
    const start: Touch | null = this.started && this.script
      ? { at: 0, x: clamp(this.ball.x, 3, 102), y: clamp(this.ball.y, 3, 65), z: 0, who: this.ball.by, leaves: "pied" }
      : null;
    this.started = true;
    this.reached = orders.to;
    this.script = writePlay({ ...orders, start, lineups: this.lineups, formations, rng: rng.fork(`lot:${orders.from}:${orders.to}`) });
    this.at = 0;
    this.cue = 0;
    this.spot = 0;
    this.over = false;
    return new Promise((done) => (this.ended = done));
  }

  /** After the half-time whistle: everybody in his half, the ball on its spot. */
  line(): void {
    this.started = false;
    this.script = null;
    this.over = true;
    this.joy = null;
    this.ball = { ...CENTRE, z: 0, by: null, held: false, leaves: "mort" };
    this.figures = this.lineups.flatMap((ids, side) =>
      ids.flatMap((id, slot) => (id === null ? [] : [this.figure(id, { side: side as Team, slot })])),
    );
    Object.assign(this.camera, { x: CENTRE.x, zoom: 1, fx: CENTRE.x, fy: MIDDLE });
  }

  step(realMs: number): void {
    const real = Math.min(realMs, 60) / 1000;
    this.life += real;
    if (this.joy) this.joy.since += real * 1000;
    if (this.hold.ms > 0) {
      this.hold.ms -= real * 1000;
      if (this.hold.ms <= 0 && this.hold.cut) this.kickOff();
    } else if (this.script) this.advance(real * this.rate);
    this.run(real);
    this.film(real);
  }

  // --- The script ---

  private advance(seconds: number): void {
    const play = this.script!;
    const was = this.at;
    this.at += seconds * 1000;
    while (this.spot < play.spots.length && play.spots[this.spot]!.at <= this.at) {
      const { at, side } = play.spots[this.spot++]!;
      const taker = play.touches.find((t) => t.at >= at && t.who)?.who;
      const shot = play.cues.find((c) => c.at >= at)!.event;
      this.onSpot(side, this.figures.find((f) => same(taker, f.who))?.id ?? null, shot.min);
    }
    while (this.cue < play.cues.length && play.cues[this.cue]!.at <= this.at) {
      const { event, at } = play.cues[this.cue++]!;
      // The picture stands on the moment itself, not one frame later.
      this.ball = ballAt(play.touches, Math.max(at, was));
      this.show(event);
      const wait = this.onCue(event) ?? 0;
      if (wait > 0) this.waiting = { ms: wait, from: at + IN_NET, cut: event.t === "goal" };
    }
    if (this.waiting && this.at >= this.waiting.from) {
      // The ball has rolled into the net meanwhile: that is part of the wait.
      this.hold = { ms: Math.max(1, this.waiting.ms - IN_NET / this.rate), cut: this.waiting.cut };
      this.at = this.waiting.from;
      this.waiting = null;
    }
    this.ball = ballAt(play.touches, this.at);
    if (!this.over && this.at >= play.ms && this.hold.ms <= 0) {
      this.over = true;
      this.lineups = play.lineups;
      this.ended?.();
      this.ended = null;
    }
  }

  private show(event: Told): void {
    const team = "side" in event ? (event.side === "home" ? 0 : 1) : 0;
    if (event.t === "goal") {
      const own = event.kind === "csc";
      const scorer = own ? null : (this.figures.find((f) => f.who.side === team && f.id === event.scorer)?.who ?? null);
      this.joy = { side: team, scorer, since: 0, end: team === 0 ? 1 : 0 };
    } else if (event.t === "card" && event.color === "rouge") this.leave(team, event.player);
    else if (event.t === "injury") {
      const hurt = this.figures.find((f) => f.who.side === team && f.id === event.player);
      if (hurt) hurt.gesture = "down";
    } else if (event.t === "sub") {
      const gone = this.figures.find((f) => f.who.side === team && f.id === event.out);
      const slot = gone?.who.slot ?? this.free(team);
      this.leave(team, event.out);
      if (slot >= 0) this.figures.push({ ...this.figure(event.in, { side: team, slot }), ...DOOR, shown: 0 });
    }
  }

  private free(side: Team): number {
    const taken = new Set(this.figures.filter((f) => f.who.side === side && !f.leaving).map((f) => f.who.slot));
    return Array.from({ length: 11 }, (_, i) => i).find((i) => !taken.has(i)) ?? -1;
  }
  private leave(side: Team, id: string): void {
    const figure = this.figures.find((f) => f.who.side === side && f.id === id);
    if (figure) Object.assign(figure, { leaving: true, gesture: null });
  }

  /** The end of a celebration: cut to the centre circle. */
  private kickOff(): void {
    this.joy = null;
    const next = this.script!.touches.find((t) => t.at > this.at && t.x === CENTRE.x && t.y === CENTRE.y);
    this.at = next ? next.at : this.at + KICK_OFF - IN_NET;
    this.ball = ballAt(this.script!.touches, this.at);
    for (const f of this.figures) Object.assign(f, this.lined(f.who), { vx: 0, vy: 0, gesture: null });
    Object.assign(this.camera, { x: CENTRE.x, zoom: 1.12, fx: CENTRE.x, fy: MIDDLE });
    this.onCut();
  }

  // --- The players ---

  private figure(id: string, who: Actor): Figure {
    return {
      id, who, ...this.lined(who), vx: 0, vy: 0, facing: who.side === 0 ? 1 : -1,
      stride: (who.slot * 0.37) % 1, gesture: null, shown: 1, leaving: false,
    };
  }

  /** The place of a player at a kick-off: in his half, out of the circle. */
  private lined(who: Actor): Spot {
    const at = turned(who.side, anchor(this.options.formations[who.side], who, CENTRE));
    return turned(who.side, { x: Math.min(at.x, LENGTH / 2 - 1.2 - 9 * Math.max(0, 1 - Math.abs(at.y - MIDDLE) / 9)), y: at.y });
  }

  private run(real: number): void {
    const { formations } = this.options;
    const ball = this.ball;
    const play = this.script;
    const goalkick = ball.leaves === "mort" && ball.x === CENTRE.x && ball.y === CENTRE.y;
    // Nobody waits in slow motion: the players keep moving a little when time nearly stops.
    const pace = Math.max(this.rate, 0.45);
    const closest = [0, 1].map((side) =>
      this.figures
        .filter((f) => f.who.side === side && f.who.slot !== 0 && !f.leaving)
        .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))
        .slice(0, 2),
    );
    for (const f of this.figures) {
      const { target, speed, late } = this.wish(f, play, goalkick, closest[f.who.side]!, formations[f.who.side]);
      const [dx, dy] = [target.x - f.x, target.y - f.y];
      const d = Math.hypot(dx, dy);
      const wanted = Math.min(speed * (this.joy ? 1 : pace), d / Math.max(real, 0.001));
      const ease = Math.min(1, real * (late ? 14 : 7) * Math.max(1, pace));
      f.vx += ((d > 0.05 ? (dx / d) * wanted : 0) - f.vx) * ease;
      f.vy += ((d > 0.05 ? (dy / d) * wanted : 0) - f.vy) * ease;
      f.x += f.vx * real;
      f.y += f.vy * real;
      const v = Math.hypot(f.vx, f.vy);
      f.stride = (f.stride + Math.min(v / 4.4, 2.9) * real) % 1;
      if (Math.abs(f.vx) > 1.1) f.facing = f.vx > 0 ? 1 : -1;
      else if (v < 0.8 && Math.abs(ball.x - f.x) > 2) f.facing = ball.x > f.x ? 1 : -1;
      f.shown = clamp(f.shown + (f.leaving && f.y > WIDTH + 1 ? -real * 3 : f.leaving ? 0 : real * 3), 0, 1);
      f.gesture = this.gesture(f, play);
    }
    this.figures = this.figures.filter((f) => !f.leaving || f.shown > 0);
    // Two players never stand in one another.
    for (let i = 0; i < this.figures.length; i++) {
      for (let j = i + 1; j < this.figures.length; j++) {
        const [a, b] = [this.figures[i]!, this.figures[j]!];
        const [dx, dy] = [b.x - a.x, b.y - a.y];
        const d = Math.hypot(dx, dy);
        if (d > 1.7 || d === 0) continue;
        const push = ((1.7 - d) / d) * 0.5 * Math.min(1, real * 5);
        a.x -= dx * push; a.y -= dy * push;
        b.x += dx * push; b.y += dy * push;
      }
    }
  }

  /** Where a player wants to be, and how fast he goes there, in metres a second. */
  private wish(f: Figure, play: Play | null, kickOff: boolean, closest: Figure[], formation: FormationId): { target: Spot; speed: number; late?: boolean } {
    const ball = this.ball;
    if (f.leaving) return { target: { x: DOOR.x, y: WIDTH + 6 }, speed: 9 };
    if (this.joy) return this.rejoice(f);
    if (f.gesture === "down") return { target: f, speed: 0 };
    // A touch to come, or a tackle: he is there in time.
    const soon = 2_600;
    const touch = play?.touches.find((t) => t.at > this.at && t.at < this.at + soon && same(t.who, f.who));
    const run = play?.runs.find((r) => r.at > this.at - 260 && r.at < this.at + soon && same(r.who, f.who));
    const next = run && (!touch || run.at < touch.at) ? run : touch;
    const mine = ball.held && same(ball.by, f.who);
    if (next && !mine) {
      const seconds = Math.max((next.at - this.at) / 1000, 0.05);
      return { target: next, speed: clamp(Math.hypot(next.x - f.x, next.y - f.y) / seconds, 0, 24), late: true };
    }
    if (mine) {
      const aim = play?.touches.find((t) => t.at > this.at);
      const dir = aim && aim.x < ball.x ? -1 : 1;
      return { target: { x: ball.x - dir * 0.7, y: ball.y - 0.3 }, speed: 22, late: true };
    }
    const breath = { x: Math.sin(this.life * 0.7 + f.who.slot * 1.7) * 1.1, y: Math.cos(this.life * 0.6 + f.who.slot * 2.3) * 1.1 };
    if (kickOff || !play) {
      const at = this.lined(f.who);
      return { target: { x: at.x + breath.x * 0.5, y: at.y + breath.y * 0.5 }, speed: 5 };
    }
    const place = anchor(formation, f.who, ball);
    const theirs = ball.by && ball.by.side !== f.who.side && ball.leaves !== "mort";
    const rank = closest.indexOf(f);
    if (theirs && rank >= 0) {
      // Goal side of the ball; the second one covers.
      const home = turned(f.who.side, { x: 0, y: MIDDLE });
      const d = Math.max(1, Math.hypot(home.x - ball.x, home.y - ball.y));
      const off = rank === 0 ? 2.4 : 8;
      const target = { x: ball.x + ((home.x - ball.x) / d) * off, y: ball.y + ((home.y - ball.y) / d) * off + (rank ? 4 : 0) };
      return { target, speed: clamp(Math.hypot(target.x - f.x, target.y - f.y) * 1.8, 0, 9.5) };
    }
    const target = { x: place.x + breath.x, y: place.y + breath.y };
    return { target, speed: clamp(Math.hypot(target.x - f.x, target.y - f.y) * 0.9, 0, 9) };
  }

  /** After a goal: the scorer goes to the corner, his team follows, the others walk back. */
  private rejoice(f: Figure): { target: Spot; speed: number } {
    const { side, scorer, end } = this.joy!;
    const near = this.ball.y > MIDDLE ? 1 : -1;
    const corner = { x: end === 1 ? LENGTH - 7 : 7, y: MIDDLE + near * 19 };
    if (f.who.side !== side) {
      const back = this.lined(f.who);
      return { target: f.who.slot === 0 ? f : back, speed: f.who.slot === 0 ? 0 : 2.2 };
    }
    if (f.who.slot === 0) return { target: f, speed: 0 };
    if (scorer && same(scorer, f.who)) return { target: corner, speed: 9 };
    const lead = scorer && this.figures.find((g) => same(scorer, g.who));
    const heart = lead ?? corner;
    const a = f.who.slot * 2.4;
    const late = f.who.slot < 5 ? 9 : 3;
    return {
      target: { x: heart.x - (end === 1 ? 1 : -1) * (1.6 + late * 0.6) + Math.cos(a) * 1.8, y: heart.y + Math.sin(a) * (1.6 + late * 0.3) },
      speed: f.who.slot < 5 ? 6.5 : 9.5,
    };
  }

  private gesture(f: Figure, play: Play | null): Gesture | null {
    if (f.leaving) return null;
    if (this.joy) {
      const v = Math.hypot(f.vx, f.vy);
      if (f.who.side !== this.joy.side) {
        // The keeper is beaten on the ground, then gets up like the others.
        if (f.who.slot === 0 && this.joy.since < 900) return "dive";
        return f.who.slot % 3 !== 1 && f.who.slot !== 0 && v < 2.6 ? "bow" : null;
      }
      if (f.who.slot === 0) return "cheer";
      return v > 2.4 ? null : Math.sin(this.life * 9 + f.who.slot) > 0.2 && !this.options.still ? "leap" : "cheer";
    }
    if (f.gesture === "down") return this.restarted() ? null : "down";
    if (!play) return null;
    const saves = play.runs.find((r) => f.who.slot === 0 && same(r.who, f.who) && this.at > r.at - 230 && this.at < r.at + 420);
    if (saves && Math.abs(saves.y - MIDDLE) > 0.5) {
      f.facing = saves.y > MIDDLE === (f.who.side === 1) ? -1 : 1;
      return "dive";
    }
    const kicked = play.touches.find((t) => same(t.who, f.who) && (t.leaves === "tir" || t.leaves === "lob") && this.at >= t.at - 40 && this.at < t.at + 190);
    if (kicked) f.facing = play.touches[play.touches.indexOf(kicked) + 1]!.x > kicked.x ? 1 : -1;
    return kicked ? "kick" : null;
  }

  private restarted(): boolean {
    return this.ball.leaves !== "mort";
  }

  // --- The camera ---

  private film(real: number): void {
    const c = this.camera;
    const { ball, joy, script: play } = this;
    let [x, zoom, fx, fy] = [ball.x, 1, ball.x, clamp(ball.y, 14, 54)];
    const half = 21;
    if (joy) {
      const scorer = this.figures.find((f) => same(joy.scorer, f.who));
      if (scorer && joy.since > 350) [x, zoom, fx, fy] = [scorer.x, 1.62, scorer.x, scorer.y - 2];
      else [x, zoom, fx, fy] = [ball.x, 1.5, joy.end === 1 ? LENGTH : 0, MIDDLE];
    } else if (play) {
      // It goes in for a shot, a little before it, and comes out once it is over.
      const shot = play.touches.find((t) => t.leaves === "tir" && t.who && this.at > t.at - 900 && this.at < t.at + 900);
      if (shot) {
        const end = shot.x > LENGTH / 2 ? LENGTH : 0;
        [x, zoom, fx, fy] = [(ball.x + end) / 2, 1.42, end - Math.sign(end - LENGTH / 2) * 7, MIDDLE];
      } else if (this.rate < 0.5) zoom = 1.16;
    }
    if (this.options.still) {
      // Nothing slides: three fixed cameras, and a cut from one to the next.
      const places = [24, LENGTH / 2, LENGTH - 24];
      const near = places.reduce((a, b) => (Math.abs(b - ball.x) < Math.abs(a - ball.x) ? b : a));
      if (Math.abs(ball.x - c.x) > 20) c.x = near;
      Object.assign(c, { zoom: 1, fx: c.x, fy: MIDDLE });
      return;
    }
    const quick = Math.max(1, Math.min(this.rate, 2)) * (joy ? 1.3 : 1);
    const k = 1 - Math.exp(-real * 3.4 * quick);
    c.x += (clamp(x, half, LENGTH - half) - c.x) * k;
    c.zoom += (zoom - c.zoom) * (1 - Math.exp(-real * 4.2 * quick));
    c.fx += (fx - c.fx) * (1 - Math.exp(-real * 5 * quick));
    c.fy += (fy - c.fy) * (1 - Math.exp(-real * 5 * quick));
  }

  /** How much the net of a goal is pushed, from 0 to 1. */
  net(end: 0 | 1): number {
    if (!this.joy || this.joy.end !== end) return 0;
    const t = this.joy.since / 1000;
    return t < 0.12 ? t / 0.12 : Math.exp(-(t - 0.12) * 2.2) * (0.75 + 0.25 * Math.cos((t - 0.12) * 16));
  }

  /** The minute of the match, with its fraction. */
  get minute(): number {
    return this.script ? minuteAt(this.script, this.at) : this.reached;
  }

  /** For who shows a name over the ball. */
  get holder(): Figure | null {
    return this.figures.find((f) => same(this.ball.by, f.who) && !f.leaving) ?? null;
  }
}
