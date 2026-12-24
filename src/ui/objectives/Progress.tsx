import { useEffect } from "react";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import type { Objective } from "../../modes/objectives";
import { ObjectiveRow, RewardView } from "./ObjectiveRow";

/** The gauges have filled: what is finished is stamped. */
const STAMP_MS = 750;

/** What a match moved in the objectives (post-match). */
export function Progress({ moves }: { moves: { objective: Objective; from: number }[] }) {
  const won = moves.some((m) => m.objective.progress >= m.objective.target);
  useEffect(() => {
    if (!won) return;
    const timer = window.setTimeout(() => {
      sound.play("levelup", { volume: 0.8 });
      haptic("success");
    }, STAMP_MS);
    return () => window.clearTimeout(timer);
  }, [won]);

  // The finished ones first.
  const rows = [...moves].sort((a, b) => Number(b.objective.progress >= b.objective.target) - Number(a.objective.progress >= a.objective.target));
  return (
    <ul className="obj-list obj-list--moved" data-arrived="">
      {rows.map(({ objective, from }, i) => (
        <ObjectiveRow key={objective.id} objective={objective} from={from} order={i}>
          <RewardView reward={objective.reward} />
          {objective.progress >= objective.target && <span className="obj-stamp obj-stamp--won display">Gagné</span>}
        </ObjectiveRow>
      ))}
    </ul>
  );
}
