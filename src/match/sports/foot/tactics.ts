/**
 * The three ways of playing: each takes the upper hand over one of the others, and is taken by the third.
 */
import type { Rng } from "../../../core/rng";
import type { TacticId } from "./types";

export const TACTICS: Record<TacticId, { label: string; effect: string }> = {
  pressing: { label: "Pressing haut", effect: "Prend le dessus sur l'équilibré, mais fatigue plus vite" },
  equilibre: { label: "Équilibré", effect: "Prend le dessus sur la contre-attaque" },
  contre: { label: "Contre-attaque", effect: "Prend le dessus sur le pressing haut" },
};

const BEATS: Record<TacticId, TacticId> = { pressing: "equilibre", equilibre: "contre", contre: "pressing" };

/**
 * What the upper hand multiplies a team's shots by, and divides the other's by. Pressing needs more of it, to make up
 * for the legs it costs.
 */
const EDGE: Record<TacticId, number> = { pressing: 1.17, equilibre: 1.12, contre: 1.11 };

export function tacticEdge(mine: TacticId, theirs: TacticId): number {
  if (BEATS[mine] === theirs) return EDGE[mine];
  if (BEATS[theirs] === mine) return 1 / EDGE[theirs];
  return 1;
}

/** Stamina a starter loses in each quarter of an hour. */
export const staminaCost = (t: TacticId): number => (t === "pressing" ? 8 : 6);

/** A computer's club plays its habit 7 times in 10, and one of the two other tactics otherwise. */
export function computerTactic(style: TacticId, rng: Rng): TacticId {
  if (rng.chance(0.7)) return style;
  return rng.pick((Object.keys(TACTICS) as TacticId[]).filter((t) => t !== style));
}
