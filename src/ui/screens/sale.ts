import { create } from "zustand";
import type { NavAction, Screen } from "../../app/nav";

/** The balance before a card was sold: the collection opens on it and rolls to the new one, once. */
export const useSale = create<{ from: number | null }>(() => ({ from: null }));

/** Where the game goes once a card is sold: to the collection, at the place it was left when the card came from it. */
export function afterSale(stack: Screen[]): NavAction {
  return stack[stack.length - 2]?.id === "collection" ? { t: "pop" } : { t: "tab", tab: "collection" };
}
