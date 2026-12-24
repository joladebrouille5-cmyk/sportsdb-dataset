import { useEffect } from "react";
import { useGame } from "../core/store";
import { renewMercato } from "../economy/mercato";
import { settleObjectives } from "../modes/objectives";
import { useNow } from "../ui/screens/now";

/**
 * Keeps the objectives and the mercato at today: once the club has players, at midnight, and when the game comes back.
 * A finished match and an opened pack settle the objectives themselves before counting.
 */
export function useDaily(): void {
  const catalog = useGame((s) => s.catalog);
  const due = useGame((s) =>
    s.save.club !== null && Object.keys(s.save.owned).length > 0 && (s.save.objectives === null || s.save.mercato === null));
  const playing = useGame((s) => s.save.club !== null && Object.keys(s.save.owned).length > 0);
  const now = useNow(false);

  useEffect(() => {
    if (!catalog || !playing) return;
    const { save, update } = useGame.getState();
    const today = renewMercato(settleObjectives(save, catalog, new Date()), catalog, new Date());
    if (today !== save) update(() => today);
  }, [catalog, playing, due, now]);
}
