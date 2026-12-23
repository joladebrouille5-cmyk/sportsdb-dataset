/**
 * The football match, pure and deterministic: six quarters of an hour, played minute by minute so that a card, a change
 * or a choice weighs from the next minute on.
 *
 * Chance comes from forks of the match seed, one per use, and each per-minute stream draws the same count of numbers
 * whatever happens: a decision changes nothing it has no part in.
 */
import { chemistryFactor, linkBetween } from "../../../club/chemistry";
import { fit, FORMATIONS } from "../../../club/formations";
import { makeRng, type Rng } from "../../../core/rng";
import type { Card, FootPos } from "../../../data/types";
import type { DecisionEvent, MatchRunner, Side } from "../../engine";
import {
  canChange, computerChanges, endChoices, fatigueFactor, halfTimeChoices, hourChoices, injuryChoices, MAX_CHANGES,
  redCardChoices, replacements, slotPos, tiredFirst, type Change, type Choice,
} from "./decisions";
import { computerTactic, staminaCost, tacticEdge } from "./tactics";
import { say, type Line } from "./text";
import type { FootEvent, FootResult, GoalKind, LiveStats, MatchSetup, Mode, Player, TeamState } from "./types";

// --- The model's constants, set by `npm run simulate` ---

/** Shots of a team in 90 minutes against an equal one. */
const SHOTS = 11.6;
/** How sharply possession follows creation, and shots follow possession, and attack over defence. */
const POSSESSION_POWER = 1.5;
const SHOTS_FROM_POSSESSION = 0.45;
const SHOTS_FROM_ATTACK = 0.93;
/** A shot's chance of going in when the shooter is worth the keeper, and how sharply the two weigh on it. */
const CONVERSION = 0.116;
const CONVERSION_POWER = 1.15;
const PENALTY_SHARE = 0.012;
const PENALTY_CONVERSION = 0.76;
const OWN_GOAL_SHARE = 0.03;
const ASSIST_SHARE = 0.72;
/** Per team and per match. */
const YELLOWS = 1.7;
const REDS = 0.03;
const INJURIES = 0.125;
/** Forces of a team, for each player short of eleven. */
const SHORT_HANDED = 0.85;
/** What a mode does to the shots a team makes and concedes. */
const MADE: Record<Mode, number> = { normal: 1, attaque: 1.25, ferme: 0.7 };
const CONCEDED: Record<Mode, number> = { normal: 1, attaque: 1.25, ferme: 0.75 };
/** Chances told per quarter of an hour, goals included: beyond, shots only count in the figures. */
const HIGHLIGHTS = 2;

// --- Lines and weights ---

type Role = "g" | "def" | "mid" | "att";
const ROLE: Record<FootPos, Role> = {
  G: "g", DD: "def", DC: "def", DG: "def", MDC: "mid", MC: "mid", MOC: "mid", AD: "att", AG: "att", BU: "att",
};
/** How much each line counts in the team's attack, creation and defence. */
const IN_ATTACK: Record<Role, number> = { g: 0, def: 0.1, mid: 0.5, att: 1 };
const IN_CREATION: Record<Role, number> = { g: 0, def: 0.4, mid: 1, att: 0.5 };
const IN_DEFENCE: Record<Role, number> = { g: 0, def: 1, mid: 0.6, att: 0.15 };
/** Who shoots, who passes, who is booked. */
const SHOOTS: Record<Role, number> = { g: 0, def: 0.3, mid: 0.7, att: 1 };
const PASSES: Record<Role, number> = { g: 0, def: 0.4, mid: 1, att: 0.7 };
const FOULS: Record<FootPos, number> = { G: 0.1, DD: 1, DC: 1, DG: 1, MDC: 1.2, MC: 0.9, MOC: 0.6, AD: 0.4, AG: 0.4, BU: 0.4 };

const PHASE_ENDS = [15, 30, 45, 60, 75];
const other = (i: number) => 1 - i;
const SIDES: Side[] = ["home", "away"];
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

interface Forces { attack: number; creation: number; defence: number }
interface Tally { goals: number; assists: number; saves: number; yellow: number; red: number }
/** A player on the pitch, where they stand. */
interface Placed { slot: number; player: Player; pos: FootPos }

export class FootMatch implements MatchRunner<FootEvent, FootResult> {
  private readonly rng: Rng;
  private readonly teams: [TeamState, TeamState];
  private readonly user: number;
  /** What is left to play, in order; a step returning true ends the batch. */
  private readonly steps: (() => boolean)[] = [];
  private step = 0;
  private batch: FootEvent[] = [];
  private readonly events: FootEvent[] = [];
  private pending: { event: DecisionEvent; choices: Choice[] } | null = null;
  private asked = 0;
  private halfAsked = false;

  /** Each side's forces, kept until someone tires, leaves or comes on. */
  private readonly strength: (Forces | null)[] = [null, null];
  private readonly shotDraws: Rng[];
  private readonly cardDraws: Rng[];
  private readonly injuryDraws: Rng[];

  private readonly score: [number, number] = [0, 0];
  private readonly shots: [number, number] = [0, 0];
  private readonly onTarget: [number, number] = [0, 0];
  private readonly tallies = new Map<string, Tally>();
  private readonly played: [Set<string>, Set<string>];
  private possession = 0;
  private minutes = 0;
  /** The quarter of an hour under way. */
  private phase = { possession: 0, minutes: 0, shots: [0, 0], goals: 0, chances: 0, attacks: [] as { side: number; goal: boolean }[] };
  private phases = 0;

  constructor(setup: MatchSetup) {
    this.rng = makeRng(setup.seed);
    this.user = setup.userSide === null ? -1 : SIDES.indexOf(setup.userSide);
    this.teams = SIDES.map((side, i): TeamState => {
      const sheet = setup[side];
      const tactic = i !== this.user && sheet.style ? computerTactic(sheet.style, this.rng.fork(`style:${side}`)) : setup.tactics[i]!;
      return {
        side, sheet, tactic, mode: "normal", changes: 0, bench: [...sheet.bench],
        slots: sheet.xi.map((card) => ({ card, stamina: 100, booked: false })),
      };
    }) as [TeamState, TeamState];
    this.played = [new Set(setup.home.xi.map((c) => c.id)), new Set(setup.away.xi.map((c) => c.id))];
    this.shotDraws = SIDES.map((s) => this.rng.fork(`tirs:${s}`));
    this.cardDraws = SIDES.map((s) => this.rng.fork(`cartons:${s}`));
    this.injuryDraws = SIDES.map((s) => this.rng.fork(`blessures:${s}`));
    this.schedule();
  }

  get done(): boolean {
    return this.step >= this.steps.length;
  }

  next(): FootEvent[] {
    if (this.pending) throw new Error("une décision attend une réponse");
    while (!this.done) if (this.steps[this.step++]!()) break;
    // The question comes after everything else that happened in that minute.
    // (Read again: a step has set it since the guard above.)
    const asked = this.pending as FootMatch["pending"];
    if (asked) this.emit(asked.event);
    const batch = this.batch;
    this.batch = [];
    return batch;
  }

  decide(optionId: string): void {
    const pending = this.pending;
    if (!pending) throw new Error("aucune décision en attente");
    const chosen = pending.choices.find((c) => c.option.id === optionId);
    if (!chosen) throw new Error(`choix inconnu : ${optionId}`);
    this.pending = null;
    this.apply(this.user, pending.event.min, chosen);
  }

  result(): FootResult {
    if (!this.done) throw new Error("le match n'est pas fini");
    const ratings: Record<string, number> = {};
    let motm = "";
    let best = -1;
    this.teams.forEach((team, i) => {
      const margin = this.score[i]! - this.score[other(i)]!;
      for (const card of [...team.sheet.xi, ...team.sheet.bench]) {
        if (!this.played[i]!.has(card.id)) continue;
        const t = this.tally(card.id);
        const guards = ROLE[card.pos] === "g" || ROLE[card.pos] === "def";
        const raw = 6 + t.goals + 0.6 * t.assists + 0.3 * t.saves - 0.2 * t.yellow - 1.5 * t.red +
          (guards && this.score[other(i)] === 0 ? 0.5 : 0) + 0.3 * Math.sign(margin);
        const rating = Math.round(clamp(raw, 3, 10) * 10) / 10;
        ratings[card.id] = rating;
        // The best rating, a winner's at equal ratings.
        const rank = rating * 100 + (margin > 0 ? 1 : 0);
        if (rank > best) [best, motm] = [rank, card.id];
      }
    });
    return { score: [...this.score], events: [...this.events], ratings, motm, stats: this.stats() };
  }

  // --- The course of the match ---

  private schedule(): void {
    const last = 90 + this.rng.fork("temps-additionnel").int(1, 5);
    this.steps.push(() => {
      this.whistle(1, "start");
      return false;
    });
    for (let min = 1; min <= last; min++) {
      this.steps.push(() => this.minute(min));
      if (PHASE_ENDS.includes(min)) this.steps.push(() => this.breakAt(min));
      if (min === 70) this.steps.push(() => this.computerPlan(70, (margin) => margin < 0, "attaque"));
      if (min === 78) this.steps.push(() => this.endDecision(78));
      if (min === 80) this.steps.push(() => this.computerPlan(80, (margin) => margin === 1, "ferme"));
    }
    this.steps.push(() => {
      this.closePhase(last);
      this.whistle(last, "end");
      return true;
    });
  }

  private breakAt(min: number): boolean {
    this.closePhase(min);
    if (min === 45) {
      this.whistle(45, "half");
      if (this.user >= 0) {
        this.halfAsked = true;
        this.ask(45, "mi-temps", "Mi-temps", halfTimeChoices());
      }
    }
    if (min === 60) this.hour(60);
    return true;
  }

  private hour(min: number): void {
    this.teams.forEach((team, i) => {
      if (i === this.user) {
        if (this.asked < 3) this.ask(min, "changements", "Changements", hourChoices(team));
      } else {
        for (const change of computerChanges(team)) this.substitute(i, min, change);
      }
    });
  }

  /** The computer takes this posture if its lead calls for it. */
  private computerPlan(min: number, calls: (margin: number) => boolean, mode: Mode): boolean {
    this.teams.forEach((team, i) => {
      const margin = this.score[i]! - this.score[other(i)]!;
      if (i !== this.user && calls(margin)) this.changePlan(i, min, mode);
    });
    return false;
  }

  private endDecision(min: number): boolean {
    if (this.user < 0 || this.asked >= 3) return false;
    const margin = this.score[this.user]! - this.score[other(this.user)]!;
    if (Math.abs(margin) > 1) return false;
    this.ask(min, "fin", "Fin de match", endChoices(margin > 0));
    return true;
  }

  private minute(min: number): boolean {
    const forces = [this.forces(0), this.forces(1)] as const;
    const made = forces.map((f) => f.creation ** POSSESSION_POWER);
    const share = made[0]! / (made[0]! + made[1]!);
    this.possession += share;
    this.minutes++;
    this.phase.possession += share;
    this.phase.minutes++;
    const means = [0, 1].map((i) => {
      const team = this.teams[i]!;
      const rival = this.teams[other(i)]!;
      return (SHOTS / 90) * (2 * (i === 0 ? share : 1 - share)) ** SHOTS_FROM_POSSESSION *
        (forces[i]!.attack / forces[other(i)]!.defence) ** SHOTS_FROM_ATTACK *
        MADE[team.mode] * CONCEDED[rival.mode] * tacticEdge(team.tactic, rival.tactic);
    });
    for (let i = 0; i < 2; i++) {
      const count = poissonAt(this.shotDraws[i]!.next(), means[i]!);
      for (let k = 0; k < count; k++) this.shot(i, min, k);
    }
    for (let i = 0; i < 2; i++) this.foul(i, min);
    for (let i = 0; i < 2; i++) this.injury(i, min);
    return this.pending !== null;
  }

  private closePhase(min: number): void {
    const { phase } = this;
    const share = phase.possession / Math.max(1, phase.minutes);
    const momentum = clamp((share - 0.5) * 2 + (phase.shots[0]! - phase.shots[1]!) / 5, -1, 1);
    this.emit({ t: "phase", min, stats: this.stats(), momentum, ball: this.ballPath(share) });
    this.teams.forEach((team) => {
      for (const p of team.slots) if (p) p.stamina -= staminaCost(team.tactic);
    });
    this.strength.fill(null);
    this.phases++;
    this.phase = { possession: 0, minutes: 0, shots: [0, 0], goals: 0, chances: 0, attacks: [] };
  }

  /** A few passes in the middle, then a run towards the goal for each chance of the quarter (see the `phase` event). */
  private ballPath(share: number): number[] {
    const rng = this.rng.fork(`ballon:${this.phases}`);
    const path = [0.5, 0.5];
    const to = (x: number, y: number) => path.push(Math.round(clamp(x, 0, 1) * 100) / 100, Math.round(clamp(y, 0, 1) * 100) / 100);
    const wander = () => to(0.5 + (share - 0.5) * 0.8 + (rng.next() - 0.5) * 0.5, 0.1 + rng.next() * 0.8);
    wander();
    for (const attack of this.phase.attacks) {
      const towards = (x: number) => (attack.side === 0 ? x : 1 - x);
      wander();
      to(towards(0.72 + rng.next() * 0.1), 0.15 + rng.next() * 0.7);
      to(towards(0.86 + rng.next() * 0.08), 0.3 + rng.next() * 0.4);
      if (attack.goal) {
        to(towards(1), 0.45 + rng.next() * 0.1);
        to(0.5, 0.5);
      }
    }
    wander();
    return path;
  }

  // --- Forces ---

  private placed(team: TeamState): Placed[] {
    return team.slots.flatMap((player, slot) => (player ? [{ slot, player, pos: slotPos(team, slot) }] : []));
  }

  /** What multiplies the stats of a player on a slot. */
  private factor(team: TeamState, { player, pos }: Placed, onPitch: number): number {
    // The collectif is that of the starters: a substitute plays at face value.
    const collective = team.sheet.xi.includes(player.card) ? chemistryFactor(team.sheet.chem.total) : 1;
    return fit(player.card, pos) * collective * fatigueFactor(player.stamina) *
      SHORT_HANDED ** (11 - onPitch);
  }

  private forces(i: number): Forces {
    const known = this.strength[i];
    if (known) return known;
    const team = this.teams[i]!;
    const on = this.placed(team);
    const sums = [0, 0, 0];
    const weights = [0, 0, 0];
    for (const p of on) {
      const line = ROLE[p.pos];
      const factor = this.factor(team, p, on.length);
      [IN_ATTACK[line], IN_CREATION[line], IN_DEFENCE[line]].forEach((weight, k) => {
        sums[k]! += weight * factor * p.player.card.stats[k]!;
        weights[k]! += weight;
      });
    }
    const mean = (k: number) => Math.max(1, sums[k]! / Math.max(0.01, weights[k]!));
    return (this.strength[i] = { attack: mean(0), creation: mean(1), defence: mean(2) });
  }

  private keeper(team: TeamState): Placed | null {
    const player = team.slots[0];
    return player ? { slot: 0, player, pos: "G" } : null;
  }

  // --- Events ---

  private shot(i: number, min: number, k: number): void {
    const rng = this.rng.fork(`tir:${SIDES[i]}:${min}:${k}`);
    const team = this.teams[i]!;
    const rival = this.teams[other(i)]!;
    const all = this.placed(team);
    const on = all.filter((p) => p.pos !== "G");
    if (on.length === 0) return;
    const attack = (p: Placed) => Math.max(1, p.player.card.stats[0] * this.factor(team, p, all.length));
    const penalty = rng.chance(PENALTY_SHARE);
    const shooter = penalty
      ? on.reduce((a, b) => (attack(b) > attack(a) ? b : a))
      : rng.weighted(on, (p) => SHOOTS[ROLE[p.pos]] * attack(p) ** 2);
    const keeper = this.keeper(rival);
    const save = keeper ? Math.max(1, keeper.player.card.stats[2] * this.factor(rival, keeper, this.placed(rival).length)) : 20;
    const duel = attack(shooter) / save;
    const scores = rng.chance(penalty ? PENALTY_CONVERSION * Math.sqrt(duel) : CONVERSION * duel ** CONVERSION_POWER);
    this.shots[i]!++;
    this.phase.shots[i]!++;
    if (scores) return this.goal(i, min, shooter, penalty, rng);

    const roll = rng.next();
    const saved = 0.36 / duel ** 2;
    const outcome = roll < saved ? "arret" : roll < saved + 0.06 ? "poteau" : roll < saved + 0.06 + 0.3 ? "contre" : "a_cote";
    if (outcome === "arret") {
      this.onTarget[i]!++;
      if (keeper) this.tally(keeper.player.card.id).saves++;
    }
    if (this.phase.chances + this.phase.goals >= HIGHLIGHTS || !rng.chance(0.6)) return;
    this.phase.chances++;
    this.phase.attacks.push({ side: i, goal: false });
    const player = shooter.player.card;
    const text = this.text(i, min, {
      type: "chance", player, outcome, keeper: keeper?.player.card ?? null, openDefence: this.openDefence(i, shooter.slot),
    });
    this.emit({ t: "chance", min, side: team.side, player: player.id, outcome, text });
  }

  private goal(i: number, min: number, shooter: Placed, penalty: boolean, rng: Rng): void {
    const team = this.teams[i]!;
    const rival = this.teams[other(i)]!;
    let scorer = shooter.player.card;
    let assist: Card | null = null;
    let kind: GoalKind = penalty ? "penalty" : "jeu";
    const unlucky = this.placed(rival).filter((p) => p.pos !== "G");
    if (!penalty && unlucky.length > 0 && rng.chance(OWN_GOAL_SHARE)) {
      kind = "csc";
      scorer = rng.weighted(unlucky, (p) => (ROLE[p.pos] === "def" ? 1 : 0.15)).player.card;
    } else if (!penalty) {
      const mates = this.placed(team).filter((p) => p.pos !== "G" && p.slot !== shooter.slot);
      if (mates.length > 0 && rng.chance(ASSIST_SHARE)) {
        assist = rng.weighted(mates, (p) => PASSES[ROLE[p.pos]] * Math.max(1, p.player.card.stats[1]) ** 2).player.card;
      }
      const roll = rng.next();
      if (roll < (team.tactic === "contre" ? 0.35 : 0.08)) kind = "contre";
      else if (roll < (ROLE[shooter.pos] === "def" ? 0.8 : ROLE[shooter.pos] === "att" ? 0.3 : 0.2)) kind = "tete";
      else if (roll > (ROLE[shooter.pos] === "mid" ? 0.7 : 0.93)) kind = "loin";
    }
    this.score[i]!++;
    this.onTarget[i]!++;
    this.phase.goals++;
    this.phase.attacks.push({ side: i, goal: true });
    if (kind !== "csc") this.tally(scorer.id).goals++;
    if (assist) this.tally(assist.id).assists++;
    const text = this.text(i, min, {
      type: "goal", scorer, assist, kind, sameClub: assist !== null && assist.club === scorer.club,
      openDefence: this.openDefence(i, shooter.slot),
    });
    this.emit({ t: "goal", min, side: team.side, scorer: scorer.id, assist: assist?.id ?? null, kind, text });
  }

  /** Whether the two defenders of the other side nearest to this attacker have nothing in common. */
  private openDefence(i: number, slot: number): boolean {
    const rival = this.teams[other(i)]!;
    // The other side faces this one: its right is our left.
    const at = 100 - FORMATIONS[this.teams[i]!.sheet.squad.formation][slot]!.x;
    const slots = FORMATIONS[rival.sheet.squad.formation];
    const near = this.placed(rival)
      .filter((p) => ROLE[p.pos] === "def")
      .sort((a, b) => Math.abs(slots[a.slot]!.x - at) - Math.abs(slots[b.slot]!.x - at));
    const [a, b] = near;
    return !a || !b || linkBetween(a.player.card, b.player.card).kind === "aucun";
  }

  private foul(i: number, min: number): void {
    const draws = this.cardDraws[i]!;
    const [whether, colour] = [draws.next(), draws.next()];
    if (whether >= (YELLOWS + REDS) / 93) return;
    const team = this.teams[i]!;
    const on = this.placed(team);
    if (on.length === 0) return;
    // A booked player holds back.
    const { slot, player } = this.rng.fork(`carton:${SIDES[i]}:${min}`)
      .weighted(on, (p) => FOULS[p.pos] * (p.player.booked ? 0.35 : 1));
    const direct = colour < REDS / (YELLOWS + REDS);
    const second = !direct && player.booked;
    const color = direct || second ? "rouge" : "jaune";
    const tally = this.tally(player.card.id);
    if (!direct) tally.yellow++;
    player.booked = true;
    if (color === "rouge") tally.red++;
    const text = this.text(i, min, { type: "card", player: player.card, color, second });
    this.emit({ t: "card", min, side: team.side, player: player.card.id, color, text });
    if (color !== "rouge") return;
    this.leave(i, min, slot);
    if (i === this.user && this.mayAsk()) this.ask(min, "rouge", "Carton rouge", redCardChoices());
  }

  private injury(i: number, min: number): void {
    const whether = this.injuryDraws[i]!.next();
    if (whether >= INJURIES / 93) return;
    const team = this.teams[i]!;
    const on = this.placed(team);
    if (on.length === 0) return;
    const { slot, player } = this.rng.fork(`blessure:${SIDES[i]}:${min}`).weighted(on, (p) => (p.pos === "G" ? 0.2 : 1));
    const text = this.text(i, min, { type: "injury", player: player.card });
    this.emit({ t: "injury", min, side: team.side, player: player.card.id, text });
    const cards = canChange(team) ? replacements(team, slot) : [];
    if (cards.length === 0) {
      this.leave(i, min, slot);
      return;
    }
    const choices = injuryChoices(team, slot, cards);
    // The injured player keeps the place until the change is made: no minute is played in between.
    if (i === this.user && this.mayAsk()) this.ask(min, "blessure", `Blessure : ${player.card.short}`, choices);
    else this.apply(i, min, choices.find((c) => c.option.neutral)!);
  }

  /** A player gone for good: their place stays empty, the goal never does. */
  private leave(i: number, min: number, slot: number): void {
    this.teams[i]!.slots[slot] = null;
    this.strength[i] = null;
    if (slot === 0) this.fillGoal(i, min);
  }

  /**
   * Nobody left in goal: the backup keeper comes on in place of a forward, or else the best defender on the pitch puts
   * the gloves on.
   */
  private fillGoal(i: number, min: number): void {
    const team = this.teams[i]!;
    const backup = team.changes < MAX_CHANGES ? team.bench.find((c) => c.pos === "G") : undefined;
    const outfield = tiredFirst(team);
    if (backup && outfield.length > 0) {
      const off = outfield.find((t) => ROLE[slotPos(team, t.slot)] === "att") ?? outfield[0]!;
      const gone = off.player.card;
      team.slots[off.slot] = null;
      this.substitute(i, min, { slot: 0, card: backup }, gone);
      return;
    }
    if (outfield.length === 0) return;
    const best = outfield.reduce((a, b) => (b.player.card.stats[2] > a.player.card.stats[2] ? b : a));
    team.slots[0] = best.player;
    team.slots[best.slot] = null;
    this.strength[i] = null;
  }

  /** Room is kept for the half-time decision, which always comes. */
  private mayAsk(): boolean {
    return !this.pending && this.asked < (this.halfAsked ? 3 : 2);
  }

  private ask(min: number, id: string, title: string, choices: Choice[]): void {
    const event: DecisionEvent = { t: "decision", min, id, title, options: choices.map((c) => c.option) };
    this.asked++;
    this.pending = { event, choices };
  }

  private apply(i: number, min: number, choice: Choice): void {
    const team = this.teams[i]!;
    if (choice.sub) this.substitute(i, min, choice.sub);
    if (choice.tactic && choice.tactic !== team.tactic) {
      team.tactic = choice.tactic;
      this.announce(i, min);
    }
    if (choice.mode) this.changePlan(i, min, choice.mode);
  }

  private changePlan(i: number, min: number, mode: Mode): void {
    if (this.teams[i]!.mode === mode) return;
    this.teams[i]!.mode = mode;
    this.announce(i, min);
  }

  private announce(i: number, min: number): void {
    const team = this.teams[i]!;
    const text = this.text(i, min, { type: "plan", mode: team.mode, tactic: team.tactic });
    this.emit({ t: "plan", min, side: team.side, text });
  }

  /** `out` is given when the player coming off does not hold the slot taken. */
  private substitute(i: number, min: number, { slot, card }: Change, out = this.teams[i]!.slots[slot]!.card): void {
    const team = this.teams[i]!;
    team.slots[slot] = { card, stamina: 100, booked: false };
    this.strength[i] = null;
    team.bench = team.bench.filter((c) => c.id !== card.id);
    team.changes++;
    this.played[i]!.add(card.id);
    const text = this.text(i, min, { type: "sub", out, in: card });
    this.emit({ t: "sub", min, side: team.side, out: out.id, in: card.id, text });
  }

  private whistle(min: number, kind: "start" | "half" | "end"): void {
    this.emit({ t: "whistle", min, kind, text: this.text(0, min, { type: "whistle", kind }) });
  }

  /** The words for what happened to side `i`. */
  private text(i: number, min: number, line: Line): string {
    return say(line, { min, team: this.teams[i]!.sheet, rival: this.teams[other(i)]!.sheet, score: [...this.score] });
  }

  private emit(event: FootEvent): void {
    this.events.push(event);
    this.batch.push(event);
  }

  private stats(): LiveStats {
    const home = this.minutes ? Math.round((100 * this.possession) / this.minutes) : 50;
    return { possession: [home, 100 - home], shots: [...this.shots], onTarget: [...this.onTarget] };
  }

  private tally(id: string): Tally {
    let t = this.tallies.get(id);
    if (!t) this.tallies.set(id, (t = { goals: 0, assists: 0, saves: 0, yellow: 0, red: 0 }));
    return t;
  }
}

/** The Poisson count that one uniform draw stands for: the stream moves by one number whatever the mean. */
function poissonAt(u: number, mean: number): number {
  let term = Math.exp(-mean);
  let sum = term;
  let k = 0;
  while (u > sum && k < 20) {
    term *= mean / ++k;
    sum += term;
  }
  return k;
}

/** The whole match at once, the player's side keeping to the neutral choices: « résultat direct ». */
export function simulateQuick(setup: MatchSetup): FootResult {
  const match = new FootMatch(setup);
  while (!match.done) {
    const last = match.next().at(-1);
    if (last?.t === "decision") match.decide(last.options.find((o) => o.neutral)!.id);
  }
  const result = match.result();
  return { ...result, events: result.events.filter((e) => e.t !== "decision") };
}
