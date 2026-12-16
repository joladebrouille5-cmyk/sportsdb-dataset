import type { Rng } from "./rng";
import { shuffle } from "./rng";

/**
 * Match events ("Carton rouge", "Ola du public"…): one is announced at the start of each turn from turn 2, for both
 * camps at once, so the player can adapt before playing. Every effect is shown in the power breakdown under the
 * event's name, like a terrain bonus. The rules live in match.ts (unitBreakdown, energyOf, playBlock, startTurn).
 */
export type TwistId = "ola" | "primetime" | "jeunes" | "carton" | "blessure" | "mercato" | "remontada" | "additionnel" | "panne";

export interface TwistDef {
  id: TwistId;
  name: string;
  /** Rule; "{T}" is the terrain's name for the events that target one. */
  text: string;
  /** For the chip on the board (≤ 5 words). */
  short: string;
  /** Targets one terrain (picked among the revealed ones). */
  lane: boolean;
  /** Turns where it can happen (a "Prime time" on turn 2 would do nothing). */
  turns: [number, number];
}

export const OLA = 4;
export const PRIME_TIME = 5;
export const JEUNES = 4;
export const CARTON = 6;
export const BLESSURE = 2;

export const TWISTS: TwistDef[] = [
  { id: "ola", name: "Ola du public", text: `Les cartes posées ce tour sur {T} gagnent +${OLA}.`, short: `Posées ce tour ici : +${OLA}`, lane: true, turns: [2, 6] },
  { id: "primetime", name: "Prime time", text: `Les cartes à 5 énergie ou plus posées ce tour gagnent +${PRIME_TIME}.`, short: `Coût 5+ posées ce tour : +${PRIME_TIME}`, lane: false, turns: [5, 6] },
  { id: "jeunes", name: "Jeunes pousses", text: `Les Communes posées ce tour gagnent +${JEUNES}.`, short: `Communes posées ce tour : +${JEUNES}`, lane: false, turns: [2, 5] },
  { id: "carton", name: "Carton rouge", text: `Sur {T}, la carte à la meilleure note de chaque camp perd ${CARTON} jusqu'à la fin.`, short: `Meilleure note de chaque camp : −${CARTON}`, lane: true, turns: [3, 6] },
  { id: "blessure", name: "Blessure", text: `Sur {T}, les cartes déjà posées perdent ${BLESSURE} jusqu'à la fin.`, short: `Cartes déjà là : −${BLESSURE}`, lane: true, turns: [3, 6] },
  { id: "mercato", name: "Mercato", text: "Chaque camp pioche une carte de plus.", short: "+1 carte piochée", lane: false, turns: [2, 4] },
  { id: "remontada", name: "Remontada", text: "Le camp qui tient le moins de terrains a +1 énergie ce tour (personne en cas d'égalité).", short: "+1 ⚡ au camp mené", lane: false, turns: [3, 6] },
  { id: "additionnel", name: "Temps additionnel", text: "Les deux camps ont +1 énergie ce tour.", short: "+1 ⚡ pour tous", lane: false, turns: [2, 6] },
  { id: "panne", name: "Coupure de courant", text: "On ne peut pas jouer sur {T} ce tour.", short: "Fermé ce tour", lane: true, turns: [2, 5] },
];
export const TWIST_BY_ID = new Map(TWISTS.map((t) => [t.id, t]));

/** An event of a match: what, when, where; `side` = the camp a Remontada helps (set when its turn starts). */
export interface Twist {
  id: TwistId;
  turn: number;
  lane?: number;
  side?: 0 | 1;
}

export const FIRST_TWIST_TURN = 2;

/** One event per turn from turn 2 to `turns`, all different, each on a turn where it means something. */
export function drawTwists(rng: Rng, turns: number): Twist[] {
  const pool = shuffle(rng, TWISTS);
  const out: Twist[] = [];
  for (let turn = FIRST_TWIST_TURN; turn <= turns; turn++) {
    const i = pool.findIndex((t) => turn >= t.turns[0] && turn <= t.turns[1]);
    if (i < 0) continue;
    const [def] = pool.splice(i, 1);
    // a terrain already revealed when the event is announced (terrain k is revealed at turn k)
    out.push(def.lane ? { id: def.id, turn, lane: Math.floor(rng() * Math.min(turn, 3)) } : { id: def.id, turn });
  }
  return out;
}

/** "Carton rouge sur Derby : la carte à la meilleure note…" */
export function twistText(t: Twist, laneName?: string): string {
  const d = TWIST_BY_ID.get(t.id)!;
  return d.text.replace("{T}", laneName ?? `le terrain ${(t.lane ?? 0) + 1}`);
}
