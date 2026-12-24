/**
 * What a team on the pitch is worth: the lines, how much each weighs, and the forces they make. Pure.
 */
import { chemistryFactor, linkBetween } from "../../../club/chemistry";
import { fit, FORMATIONS } from "../../../club/formations";
import type { Card, FootPos } from "../../../data/types";
import type { Player, TeamState } from "./types";

export type Role = "g" | "def" | "mid" | "att";
export const ROLE: Record<FootPos, Role> = {
  G: "g", DD: "def", DC: "def", DG: "def", MDC: "mid", MC: "mid", MOC: "mid", AD: "att", AG: "att", BU: "att",
};
/** How much each line counts in the team's attack, creation and defence. */
const IN_ATTACK: Record<Role, number> = { g: 0, def: 0.1, mid: 0.5, att: 1 };
const IN_CREATION: Record<Role, number> = { g: 0, def: 0.4, mid: 1, att: 0.5 };
const IN_DEFENCE: Record<Role, number> = { g: 0, def: 1, mid: 0.6, att: 0.15 };
/** Who shoots, who passes, who is booked. */
export const SHOOTS: Record<Role, number> = { g: 0, def: 0.3, mid: 0.7, att: 1 };
export const PASSES: Record<Role, number> = { g: 0, def: 0.4, mid: 1, att: 0.7 };
export const FOULS: Record<FootPos, number> = {
  G: 0.1, DD: 1, DC: 1, DG: 1, MDC: 1.2, MC: 0.9, MOC: 0.6, AD: 0.4, AG: 0.4, BU: 0.4,
};
/** Forces of a team, for each player short of eleven. */
const SHORT_HANDED = 0.85;

/** A player on the pitch, where they stand. */
export interface Placed { slot: number; player: Player; pos: FootPos }
export interface Forces { attack: number; creation: number; defence: number }
/** What each outfield line is worth at its own job: the attack's Attaque, the midfield's Création, the defence's Défense. */
export interface LineForms { att: number; mid: number; def: number }

export const fatigueFactor = (stamina: number): number => 0.85 + (0.15 * stamina) / 100;
export const slotPos = (team: TeamState, slot: number): FootPos => FORMATIONS[team.sheet.squad.formation][slot]!.pos;

export function placed(team: TeamState): Placed[] {
  return team.slots.flatMap((player, slot) => (player ? [{ slot, player, pos: slotPos(team, slot) }] : []));
}

export function keeper(team: TeamState): Placed | null {
  const player = team.slots[0];
  return player ? { slot: 0, player, pos: slotPos(team, 0) } : null;
}

/** What multiplies the stats of a player on a slot, with `onPitch` players in the team. */
export function factor(team: TeamState, { player, pos }: Placed, onPitch: number): number {
  // The collectif is that of the starters: a substitute plays at face value.
  const collective = team.sheet.xi.includes(player.card) ? chemistryFactor(team.sheet.chem.total) : 1;
  return fit(player.card, pos) * collective * fatigueFactor(player.stamina) * SHORT_HANDED ** (11 - onPitch);
}

export function forces(team: TeamState): Forces {
  const on = placed(team);
  const sums = [0, 0, 0];
  const weights = [0, 0, 0];
  for (const p of on) {
    const role = ROLE[p.pos];
    const times = factor(team, p, on.length);
    [IN_ATTACK[role], IN_CREATION[role], IN_DEFENCE[role]].forEach((weight, k) => {
      sums[k]! += weight * times * p.player.card.stats[k]!;
      weights[k]! += weight;
    });
  }
  const mean = (k: number) => Math.max(1, sums[k]! / Math.max(0.01, weights[k]!));
  return { attack: mean(0), creation: mean(1), defence: mean(2) };
}

export function lineForms(team: TeamState): LineForms {
  const on = placed(team);
  const sum: LineForms = { att: 0, mid: 0, def: 0 };
  const count: LineForms = { att: 0, mid: 0, def: 0 };
  for (const p of on) {
    const role = ROLE[p.pos];
    if (role === "g") continue;
    sum[role] += p.player.card.stats[role === "att" ? 0 : role === "mid" ? 1 : 2] * factor(team, p, on.length);
    count[role]++;
  }
  const mean = (role: keyof LineForms) => sum[role] / Math.max(1, count[role]);
  return { att: mean("att"), mid: mean("mid"), def: mean("def") };
}

/** Two defenders side by side who have nothing in common; `central` when both hold the middle. */
export interface Gap { pair: [Card, Card]; central: boolean }

/** The gap that opens in front of the attacker on `slot`: between the two nearest defenders of `rival`, if at all. */
export function gapFor(team: TeamState, slot: number, rival: TeamState): Gap | null {
  // The other side faces this one: its right is our left.
  const at = 100 - FORMATIONS[team.sheet.squad.formation][slot]!.x;
  const slots = FORMATIONS[rival.sheet.squad.formation];
  const [a, b] = placed(rival)
    .filter((p) => ROLE[p.pos] === "def")
    .sort((a, b) => Math.abs(slots[a.slot]!.x - at) - Math.abs(slots[b.slot]!.x - at));
  if (!a || !b || linkBetween(a.player.card, b.player.card).kind !== "aucun") return null;
  return { pair: [a.player.card, b.player.card], central: a.pos === "DC" && b.pos === "DC" };
}
