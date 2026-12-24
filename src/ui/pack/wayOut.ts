import type { NavAction } from "../../app/nav";
import type { PackId } from "../../economy/packs";

/**
 * Where the game goes once the cards of a pack are in the club: back where the pack was taken, or to the store. The
 * welcome pack, the first cards of a club, goes to the team they make.
 */
export function wayOut(depth: number, pack: PackId): NavAction {
  if (pack === "bienvenue") return { t: "tab", tab: "squad" };
  return depth > 1 ? { t: "pop" } : { t: "tab", tab: "store" };
}
