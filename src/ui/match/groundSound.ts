import { useEffect } from "react";
import { useNav } from "../../app/nav";
import { sound, type Ambience } from "../../fx/sound";

const AT_THE_GROUND: readonly string[] = ["prematch", "match", "postmatch"];

/** The sound of the ground while a screen of the match is on view; from one to the next it is never cut. */
export function useGroundSound(ambience: Ambience, on: boolean): void {
  useEffect(() => {
    if (!on) return;
    sound.ambience(ambience, 900);
    return () => {
      if (!AT_THE_GROUND.includes(useNav.getState().stack.at(-1)!.id)) sound.ambience(null, 700);
    };
  }, [ambience, on]);
}
