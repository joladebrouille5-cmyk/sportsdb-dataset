import { useEffect } from "react";
import { neverBuilt } from "../club/squad";
import { useGame } from "../core/store";
import { renewMercato } from "../economy/mercato";
import { settleObjectives } from "../modes/objectives";
import { useNow } from "../ui/screens/now";

/**
 * Keeps the objectives and the mercato at today: once the club has players (the mercato, once its team is composed),
 * at midnight, and when the game comes back.
 * A finished match and an opened pack settle the objectives themselves before counting.
 */
export function useDaily(): void {
  const catalog = useGame((s) => s.catalog);
  const due = useGame((s) =>
    s.save.club !== null && Object.keys(s.save.owned).length > 0 &&
    (s.save.objectives === null || s.save.objectives.daily.length === 0 || s.save.objectives.weekly.length === 0 ||
      s.save.mercato === null));
  const playing = useGame((s) => s.save.club !== null && Object.keys(s.save.owned).length > 0);
  // The mercato waits for the first team: the effect runs again when it is there.
  const built = useGame((s) => !neverBuilt(s.save.squads.foot));
  const now = useNow(false);

  useEffect(() => {
    if (!catalog || !playing) return;
    const { save, update } = useGame.getState();
    const today = renewMercato(settleObjectives(save, catalog, new Date()), catalog, new Date());
    if (today !== save) update(() => today);
  }, [catalog, playing, built, due, now]);
}
