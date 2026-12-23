import type { NavAction } from "../../app/nav";

/** Where the game goes once the cards of a pack are in the club: back where the pack was taken, or to the store. */
export function wayOut(depth: number): NavAction {
  return depth > 1 ? { t: "pop" } : { t: "tab", tab: "store" };
}
