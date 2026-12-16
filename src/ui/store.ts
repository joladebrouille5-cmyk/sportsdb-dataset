import { createContext, useContext } from "react";
import type { Catalog, Save } from "../game/types";
import type { Rng } from "../game/rng";

export type Screen = "home" | "shop" | "open" | "collection" | "team" | "duel";

export interface Ctx {
  cat: Catalog;
  save: Save;
  setSave: (s: Save) => void;
  rng: Rng;
  go: (s: Screen) => void;
}
export const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);
