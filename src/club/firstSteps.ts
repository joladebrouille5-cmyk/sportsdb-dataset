/**
 * The way from a new player to a club with its team: found the club, open the welcome pack, field the eleven. Where
 * a player stands is read from the save alone, so that the game closed at any moment resumes at the same step.
 */
import { START_TAB, type Screen } from "../app/nav";
import type { Save } from "../core/save";
import type { Catalog } from "../data/types";
import { buyPack, packRng, welcomed } from "../economy/packs";

export type FirstStep = "club" | "pack" | "equipe" | "jeu";

/** A team nobody has ever been put in. One emptied by hand, starters and bench, is taken for one too. */
const neverBuilt = ({ xi, bench }: Save["squads"]["foot"]): boolean => [...xi, ...bench].every((id) => id === null);

export function firstStep(save: Save): FirstStep {
  if (!save.club) return "club";
  if (save.pending.some((p) => p.pack === "bienvenue") || !welcomed(save)) return "pack";
  if (Object.keys(save.owned).length > 0 && neverBuilt(save.squads.foot)) return "equipe";
  return "jeu";
}

/** The save with the welcome pack waiting, for a club that has not had it. The very same save otherwise. */
export function withWelcome(save: Save, cat: Catalog, now: number): Save {
  return firstStep(save) === "pack" ? buyPack(save, "bienvenue", packRng(save), cat, now) : save;
}

/** The screen the game opens on. */
export function firstScreen(save: Save): Screen {
  switch (firstStep(save)) {
    case "club":
      return { id: "onboarding" };
    case "pack": {
      // A catalogue with nothing to give leaves no pack to open: the game goes on.
      const pack = save.pending.find((p) => p.pack === "bienvenue");
      return pack ? { id: "pack", pendingId: pack.id } : { id: START_TAB };
    }
    case "equipe":
      return { id: "squad" };
    case "jeu":
      return { id: START_TAB };
  }
}
