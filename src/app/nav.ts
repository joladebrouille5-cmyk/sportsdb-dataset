import { create } from "zustand";

export type Screen =
  | { id: "boot" } | { id: "onboarding" } | { id: "hub" } | { id: "squad" } | { id: "collection" }
  | { id: "card"; cardId: string } | { id: "store" } | { id: "pack"; pendingId: string }
  | { id: "season" } | { id: "prematch" } | { id: "match" } | { id: "postmatch" } | { id: "seasonEnd" }
  | { id: "objectives" } | { id: "settings" } | { id: "credits" } | { id: "kit" };
export type TabId = "hub" | "squad" | "store" | "collection" | "season";
const TAB_IDS: readonly string[] = ["hub", "squad", "store", "collection", "season"] satisfies TabId[];
/** Where the game opens once the club is founded. */
export const START_TAB: TabId = "collection";
/** The tab a screen is, or null for a screen pushed over one: the navigation bar shows under the tabs only. */
export function tabOf(s: Screen): TabId | null {
  return TAB_IDS.includes(s.id) ? (s.id as TabId) : null;
}
/** dir: 1 = forward, -1 = back, 0 = tab change. */
export interface NavState { stack: Screen[]; dir: 1 | -1 | 0 }
export type NavAction =
  | { t: "push"; s: Screen } | { t: "pop" } | { t: "replace"; s: Screen } | { t: "tab"; tab: TabId };

export function navReducer(st: NavState, a: NavAction): NavState {
  switch (a.t) {
    case "push":
      return { stack: [...st.stack, a.s], dir: 1 };
    case "pop": {
      const top = st.stack[st.stack.length - 1];
      // The stack is never emptied, and a match in progress is not left with the back button.
      if (st.stack.length <= 1 || top?.id === "match") return st;
      return { stack: st.stack.slice(0, -1), dir: -1 };
    }
    case "replace":
      return { stack: [...st.stack.slice(0, -1), a.s], dir: 0 };
    case "tab":
      return { stack: [{ id: a.tab }], dir: 0 };
  }
}

/**
 * What the Android back button does: never leaves a match (nor closes anything during one), closes an open sheet
 * before anything else, minimises at the root, else pops.
 */
export function backAction(stack: Screen[], sheetOpen = false): "close-sheet" | "pop" | "minimise" | "nothing" {
  if (stack[stack.length - 1]?.id === "match") return "nothing";
  if (sheetOpen) return "close-sheet";
  return stack.length > 1 ? "pop" : "minimise";
}

export const useNav = create<NavState & { go(a: NavAction): void }>((set) => ({
  stack: [{ id: "boot" }],
  dir: 0,
  go: (a) => set((st) => navReducer(st, a)),
}));
