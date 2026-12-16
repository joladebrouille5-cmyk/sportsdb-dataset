import { createContext, useContext } from "react";
import type { Catalog, Save } from "../game/types";
import type { Rng } from "../game/rng";

export type Screen = "home" | "shop" | "open" | "collection" | "deck" | "duel" | "career";

export interface Ctx {
  cat: Catalog;
  save: Save;
  setSave: (s: Save) => void;
  rng: Rng;
  go: (s: Screen) => void;
  /** Career round waiting to be played by the match screen (set by playRound, read once). */
  round: string | null;
  playRound: (id: string | null) => void;
}
export const AppCtx = createContext<Ctx>(null!);
export const useApp = () => useContext(AppCtx);
