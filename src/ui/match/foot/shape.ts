/** Where the players of a football team stand, for a ball that is somewhere: the block that goes up, drops and slides. */
import { FORMATIONS, type FormationId } from "../../../club/formations";
import { LENGTH, WIDTH } from "./field";

/** 0 plays at home and attacks towards x = 105, 1 is the visitor. */
export type Team = 0 | 1;
export interface Actor { side: Team; slot: number }
export interface Spot { x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A spot told as its team sees it, `x` from its own goal and `y` from its left, on the pitch; and the other way round. */
export const turned = (side: Team, { x, y }: Spot): Spot => (side === 0 ? { x, y } : { x: LENGTH - x, y: WIDTH - y });

/** Where the player of a slot stands when the ball is at `ball`. Both in metres of the pitch. */
export function anchor(formation: FormationId, { side, slot }: Actor, ball: Spot): Spot {
  const place = FORMATIONS[formation][slot]!;
  const at = turned(side, ball);
  const up = at.x / LENGTH - 0.5;
  const left = (place.x / 100) * WIDTH;
  if (slot === 0) {
    // The keeper closes the angle, and comes out when the play is far.
    return turned(side, { x: 3 + 9 * (up + 0.5), y: WIDTH / 2 + clamp((at.y - WIDTH / 2) * 0.14, -4, 4) });
  }
  const depth = 1 - place.y / 100;
  return turned(side, {
    x: LENGTH * clamp(0.17 + 0.5 * depth + 0.47 * up, 0.07, 0.93),
    y: clamp(WIDTH / 2 + (left - WIDTH / 2) * 0.88 + (at.y - WIDTH / 2) * 0.24, 2.5, WIDTH - 2.5),
  });
}
