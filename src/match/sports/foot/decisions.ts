/**
 * What a coach can do during a match: the choices offered to the player, each with what it changes, and the changes the
 * computer makes on its own bench. Nothing here draws a random number.
 */
import { fit, FORMATIONS } from "../../../club/formations";
import type { Card, FootPos } from "../../../data/types";
import type { DecisionOption } from "../../engine";
import type { Mode, Player, TacticId, TeamState } from "./types";

export const MAX_CHANGES = 5;
/** Under this stamina, the computer looks for fresh legs at the hour. */
const COMPUTER_TIRED = 80;
const COMPUTER_CHANGES = 3;
/** A fresh substitute may be this much weaker than the tired starter and still be worth bringing on. */
const WORTH = 0.97;

export interface Change { slot: number; card: Card }
/** An option of a decision, and what choosing it does. */
export interface Choice { option: DecisionOption; sub?: Change; mode?: Mode; tactic?: TacticId }

export const fatigueFactor = (stamina: number): number => 0.85 + (0.15 * stamina) / 100;
export const slotPos = (team: TeamState, slot: number): FootPos => FORMATIONS[team.sheet.squad.formation][slot]!.pos;

/** How far up the pitch a position is. */
const RANK: Record<FootPos, number> = { G: 0, DD: 1, DC: 1, DG: 1, MDC: 2, MC: 3, MOC: 4, AD: 5, AG: 5, BU: 5 };
const forward = (p: FootPos) => RANK[p] >= 4;
const backward = (p: FootPos) => RANK[p] >= 1 && RANK[p] <= 3;
const attacker = (p: FootPos) => RANK[p] === 5;

/** What a card is worth on a slot with this much stamina left. */
const worth = (card: Card, pos: FootPos, stamina = 100) => card.note * fit(card, pos) * fatigueFactor(stamina);

const bestFirst = (cards: Card[], pos: FootPos): Card[] => [...cards].sort((a, b) => worth(b, pos) - worth(a, pos));

export const canChange = (team: TeamState): boolean => team.changes < MAX_CHANGES && team.bench.length > 0;

/** Outfield players on the pitch, the most tired first, then the weakest. */
export function tiredFirst(team: TeamState): { slot: number; player: Player }[] {
  const left = (slot: number, p: Player) => worth(p.card, slotPos(team, slot), p.stamina);
  return team.slots
    .flatMap((player, slot) => (player && slot > 0 ? [{ slot, player }] : []))
    .sort((a, b) => a.player.stamina - b.player.stamina || left(a.slot, a.player) - left(b.slot, b.player));
}

/** The computer's changes at the hour: tired players, for those on the bench who would do as well. */
export function computerChanges(team: TeamState): Change[] {
  const changes: Change[] = [];
  let bench = team.bench.filter((c) => c.pos !== "G");
  for (const { slot, player } of tiredFirst(team)) {
    if (changes.length >= Math.min(COMPUTER_CHANGES, MAX_CHANGES - team.changes)) break;
    if (player.stamina >= COMPUTER_TIRED) continue;
    const pos = slotPos(team, slot);
    const card = bestFirst(bench, pos)[0];
    if (!card || worth(card, pos) < worth(player.card, pos, player.stamina) * WORTH) continue;
    changes.push({ slot, card });
    bench = bench.filter((c) => c !== card);
  }
  return changes;
}

// --- The decisions of the player ---

const choice = (id: string, label: string, effect: string, more: Omit<Choice, "option"> = {}, neutral = false): Choice =>
  ({ option: { id, label, effect, neutral }, ...more });

const KEEP = () => choice("garder", "Garder le plan", "Rien ne change", {}, true);
const ALL_OUT = () => choice("attaque", "Tout pour l'attaque", "Plus d'occasions, défense exposée", { mode: "attaque" });
const SHUT = (label = "Fermer le jeu") =>
  choice("ferme", label, "Moins d'occasions pour eux, et pour toi", { mode: "ferme" });

export const halfTimeChoices = (): Choice[] => [ALL_OUT(), KEEP(), SHUT()];

const entrance = (team: TeamState, slot: number, card: Card) => `Faire entrer ${card.short} pour ${team.slots[slot]!.card.short}`;

/** At the hour: a fresh attacker, fresh legs behind, or nothing. A change that cannot be made leaves a posture. */
export function hourChoices(team: TeamState): Choice[] {
  const tired = canChange(team) ? tiredFirst(team) : [];
  const front = tired.find((t) => attacker(slotPos(team, t.slot)));
  const back = tired.find((t) => !attacker(slotPos(team, t.slot)));
  const fresh = front && bestFirst(team.bench.filter((c) => forward(c.pos)), slotPos(team, front.slot))[0];
  const cover = back && bestFirst(team.bench.filter((c) => backward(c.pos) && c !== fresh), slotPos(team, back.slot))[0];
  if (!fresh && !cover) return [ALL_OUT(), KEEP(), SHUT()];
  return [
    fresh
      ? choice("offensif", entrance(team, front.slot, fresh), "Des jambes fraîches devant", { sub: { slot: front.slot, card: fresh } })
      : ALL_OUT(),
    cover
      ? choice("defensif", entrance(team, back.slot, cover), "De la fraîcheur derrière et au milieu", { sub: { slot: back.slot, card: cover } })
      : SHUT(),
    KEEP(),
  ];
}

export function endChoices(ahead: boolean): Choice[] {
  if (ahead) {
    return [SHUT(), KEEP(), choice("break", "Chercher le but du break", "Plus d'occasions, défense exposée", { mode: "attaque" })];
  }
  return [ALL_OUT(), KEEP(), choice("contre", "Jouer le contre", "Laisser venir et partir vite", { tactic: "contre" })];
}

export const redCardChoices = (): Choice[] => [SHUT("Reculer d'un cran"), KEEP(), ALL_OUT()];

/** The bench players who can take an injured player's slot, keepers for the goal and others outside while there are. */
export function replacements(team: TeamState, slot: number): Card[] {
  const pos = slotPos(team, slot);
  const suited = team.bench.filter((c) => (c.pos === "G") === (pos === "G"));
  return bestFirst(suited.length > 0 ? suited : team.bench, pos);
}

/**
 * Who comes on for an injured player: position for position, more attacking, more defensive. Without such a player on the
 * bench, the same one comes on with a change of posture. `cards` comes from `replacements` and is not empty.
 */
export function injuryChoices(team: TeamState, slot: number, cards: Card[]): Choice[] {
  const pos = slotPos(team, slot);
  const like = cards[0]!;
  const further = (up: boolean) => (pos === "G" ? undefined : cards.find((c) => c !== like && (up ? RANK[c.pos] > RANK[like.pos] : RANK[c.pos] < RANK[like.pos])));
  const more = further(true);
  const less = further(false);
  return [
    choice("poste", like.short, "Poste pour poste", { sub: { slot, card: like } }, true),
    more
      ? choice("offensif", more.short, "Plus offensif", { sub: { slot, card: more } })
      : choice("offensif", `${like.short}, et tout pour l'attaque`, "Plus d'occasions, défense exposée", { sub: { slot, card: like }, mode: "attaque" }),
    less
      ? choice("defensif", less.short, "Plus défensif", { sub: { slot, card: less } })
      : choice("defensif", `${like.short}, et fermer le jeu`, "Moins d'occasions pour eux, et pour toi", { sub: { slot, card: like }, mode: "ferme" }),
  ];
}
