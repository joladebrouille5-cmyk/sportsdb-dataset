/**
 * What a coach can do during a match: the choices offered to the player, each with what it changes, and the changes the
 * computer makes on its own bench. Nothing here draws a random number.
 */
import { chemistryFactor } from "../../../club/chemistry";
import { fit } from "../../../club/formations";
import type { Card, FootPos } from "../../../data/types";
import type { DecisionOption } from "../../engine";
import { fatigueFactor, slotPos } from "./forces";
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

/** How far up the pitch a position is. */
export const RANK: Record<FootPos, number> = { G: 0, DD: 1, DC: 1, DG: 1, MDC: 2, MC: 3, MOC: 4, AD: 5, AG: 5, BU: 5 };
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

const KEEP = () => choice("garder", "Garder le plan", "On ne change rien", {}, true);

/** Back to the normal mode: what takes the place of a posture the team already has. */
const LEVEL = (label = "Revenir à l’équilibre") =>
  choice("equilibre", label, "Autant d’occasions d’un côté que de l’autre", { mode: "normal" });

/** A choice of posture, or the way back from it when the team already has it: no choice is without effect. */
const posture = (team: TeamState, mode: Mode, offered: Choice): Choice => (team.mode === mode ? LEVEL() : offered);

const ALL_OUT = (team: TeamState) =>
  posture(team, "attaque", choice("attaque", "Tout pour l’attaque", "Plus d’occasions, défense exposée", { mode: "attaque" }));
const SHUT = (team: TeamState, label = "Fermer le jeu") =>
  posture(team, "ferme", choice("ferme", label, "Moins d’occasions pour eux, pour toi aussi", { mode: "ferme" }));

export const halfTimeChoices = (team: TeamState): Choice[] => [ALL_OUT(team), KEEP(), SHUT(team)];

/** A player coming on for the one on a slot, with what the screen needs to show both. */
function entrance(team: TeamState, id: string, label: string, effect: string, sub: Change, more: Omit<Choice, "option" | "sub"> = {}, neutral = false): Choice {
  const made = choice(id, label, effect, { sub, ...more }, neutral);
  made.option.cards = [sub.card.id, team.slots[sub.slot]!.card.id];
  return made;
}

const NO_KEEPER = "Pas de gardien : un joueur de champ dans les buts";

/** The words for what a card does not suit on a slot: `misfit`, or those of a goal without a keeper. */
function placing(team: TeamState, { slot, card }: Change, misfit: string): string | null {
  const pos = slotPos(team, slot);
  if (pos === "G" && card.pos !== "G") return NO_KEEPER;
  return fit(card, pos) < 1 ? misfit : null;
}

/** What a change at the hour brings: fresh legs, and whether they are worth as much as the tired ones. */
function freshness(team: TeamState, { slot, card }: Change, gain: string): string {
  const { card: tired, stamina } = team.slots[slot]!;
  const pos = slotPos(team, slot);
  // The collectif lifts or weighs on a starter only.
  const collective = team.sheet.xi.includes(tired) ? chemistryFactor(team.sheet.chem.total) : 1;
  // The position comes first: it is the cause when both are true.
  return placing(team, { slot, card }, "Plus frais, mais pas à son poste") ??
    (worth(card, pos) < worth(tired, pos, stamina) * collective ? "Plus frais, mais un cran en dessous" : gain);
}

function changeAtTheHour(team: TeamState, id: string, sub: Change, gain: string): Choice {
  const label = `Faire entrer ${sub.card.short} pour ${team.slots[sub.slot]!.card.short}`;
  return entrance(team, id, label, freshness(team, sub, gain), sub);
}

/** At the hour: a fresh attacker, fresh legs behind, or nothing. A change that cannot be made leaves a posture. */
export function hourChoices(team: TeamState): Choice[] {
  const tired = canChange(team) ? tiredFirst(team) : [];
  const front = tired.find((t) => attacker(slotPos(team, t.slot)));
  const back = tired.find((t) => !attacker(slotPos(team, t.slot)));
  const fresh = front && bestFirst(team.bench.filter((c) => forward(c.pos)), slotPos(team, front.slot))[0];
  const cover = back && bestFirst(team.bench.filter((c) => backward(c.pos) && c !== fresh), slotPos(team, back.slot))[0];
  if (!fresh && !cover) return [ALL_OUT(team), KEEP(), SHUT(team)];
  const relief = back && RANK[slotPos(team, back.slot)] === 1 ? "Des jambes fraîches derrière" : "Du sang frais au milieu";
  return [
    fresh ? changeAtTheHour(team, "offensif", { slot: front.slot, card: fresh }, "Des jambes fraîches devant") : ALL_OUT(team),
    cover
      ? changeAtTheHour(team, "defensif", { slot: back.slot, card: cover }, relief)
      : SHUT(team),
    KEEP(),
  ];
}

export function endChoices(team: TeamState, ahead: boolean): Choice[] {
  if (ahead) {
    const second = choice("break", "Chercher le but du break", "Plus d’occasions, défense exposée", { mode: "attaque" });
    return [SHUT(team), KEEP(), posture(team, "attaque", second)];
  }
  const counter = team.tactic === "contre"
    ? choice("presser", "Presser haut", "Récupérer plus haut, quitte à y laisser des jambes", { tactic: "pressing", mode: "normal" })
    : choice("contre", "Jouer le contre", "Les laisser venir, et partir vite", { tactic: "contre", mode: "normal" });
  return [ALL_OUT(team), KEEP(), counter];
}

export const redCardChoices = (team: TeamState): Choice[] => [SHUT(team, "Reculer d’un cran"), KEEP(), ALL_OUT(team)];

/** The bench players who can take an injured player's slot, keepers for the goal and others outside while there are. */
export function replacements(team: TeamState, slot: number): Card[] {
  const pos = slotPos(team, slot);
  const suited = team.bench.filter((c) => (c.pos === "G") === (pos === "G"));
  return bestFirst(suited.length > 0 ? suited : team.bench, pos);
}

/**
 * Who comes on for an injured player: position for position, more attacking, more defensive. The words hold against the
 * player who leaves, and against the one who comes on by default. Without such a player on the bench, that one comes on
 * with a change of posture. `cards` comes from `replacements` and is not empty.
 */
export function injuryChoices(team: TeamState, slot: number, cards: Card[]): Choice[] {
  const pos = slotPos(team, slot);
  const like = cards[0]!;
  const ranks = [RANK[team.slots[slot]!.card.pos], RANK[like.pos]];
  const further = (up: boolean) =>
    pos === "G" ? undefined : cards.find((c) => (up ? RANK[c.pos] > Math.max(...ranks) : RANK[c.pos] < Math.min(...ranks)));
  const come = (id: string, card: Card, effect: string) =>
    entrance(team, id, card.short, placing(team, { slot, card }, `${effect}, mais pas à son poste`) ?? effect, { slot, card });
  /** The same player, with a change of posture: back to level if the team already has it. */
  const also = (id: string, mode: Mode, words: string, effect: string, trade: string) => {
    const level = team.mode === mode;
    const label = `${like.short}, et ${level ? "revenir à l’équilibre" : words}`;
    const fitting = level ? "Autant d’occasions d’un côté que de l’autre" : effect;
    const misfit = `Pas à son poste ; ${level ? "autant d’occasions des deux côtés" : trade}`;
    const sub = { slot, card: like };
    return entrance(team, id, label, placing(team, sub, misfit) ?? fitting, sub, { mode: level ? "normal" : mode });
  };
  const more = further(true);
  const less = further(false);
  return [
    entrance(team, "poste", like.short, placing(team, { slot, card: like }, "Pas à son poste") ?? "Poste pour poste",
      { slot, card: like }, {}, true),
    more
      ? come("offensif", more, "Plus offensif")
      : also("offensif", "attaque", "tout pour l’attaque", "Plus d’occasions, défense exposée", "plus d’occasions, défense exposée"),
    less
      ? come("defensif", less, "Plus défensif")
      : also("defensif", "ferme", "fermer le jeu", "Moins d’occasions pour eux, pour toi aussi", "moins d’occasions des deux côtés"),
  ];
}
