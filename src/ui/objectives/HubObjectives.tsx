import type { CSSProperties } from "react";
import { useNav } from "../../app/nav";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { isDone, rewardsWaiting } from "../../modes/objectives";
import { usePressed } from "../components/Button";
import "./objectives.css";

/** The way to the objectives from the hub: the day's three at a glance, and a mark when a reward waits. */
export function HubObjectives() {
  const objectives = useGame((s) => s.save.objectives);
  const go = useNav((s) => s.go);
  const pressed = usePressed();
  if (!objectives) return null;
  const waiting = rewardsWaiting(objectives);
  const done = objectives.daily.filter(isDone).length;
  const open = () => {
    sound.play("tap");
    haptic("light");
    go({ t: "push", s: { id: "objectives" } });
  };
  return (
    <button type="button" className="hub-obj hub-in" style={{ "--i": 3 } as CSSProperties} onClick={open} {...pressed}>
      <span className="hub-obj-title display">
        <span className="tick" aria-hidden="true" />
        Objectifs
      </span>
      <span className="hub-obj-day">
        <span className="hub-obj-marks" aria-hidden="true">
          {objectives.daily.map((o) => (
            <i key={o.id} data-on={isDone(o) || undefined} />
          ))}
        </span>
        <span className="hub-obj-count display num">{done} / {objectives.daily.length}</span>
      </span>
      {waiting > 0 ? (
        <span className="hub-obj-flag display" key={waiting}>{waiting} à empocher</span>
      ) : (
        <svg className="hub-obj-go" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="m9 5 7 7-7 7" />
        </svg>
      )}
    </button>
  );
}
