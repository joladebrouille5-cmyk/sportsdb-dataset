/** How long the match waits for what it shows, in real milliseconds. */
import type { BigMoment } from "./Moment";
import type { Clock, Speed } from "./player";

/** The big moments. */
export const WAIT: Record<BigMoment["kind"], Record<Speed, number>> = {
  for: { 1: 3_300, 2: 2_500 }, against: { 1: 1_700, 2: 1_400 }, missed: { 1: 1_700, 2: 1_350 },
};
/** The boards of half-time and of the end. */
export const HALF_MS = 1_900;
export const END_MS = 2_300;
/** The option taken, before its sheet goes. The match has already gone on. */
export const SEEN_MS = 420;

/**
 * The board of half-time: `begin`, then `end` once it has been seen. Neither when the match is `closed` by then, its
 * result asked for at once or the screen left: what is on view is no longer half-time's.
 */
export async function interval(clock: Clock, closed: () => boolean, begin: () => void, end: () => void): Promise<void> {
  if (closed()) return;
  begin();
  await clock.wait(HALF_MS);
  if (!closed()) end();
}
