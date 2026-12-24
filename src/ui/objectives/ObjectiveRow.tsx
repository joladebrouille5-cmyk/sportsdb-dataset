import type { CSSProperties, ReactNode } from "react";
import { PACKS } from "../../economy/packs";
import type { Objective } from "../../modes/objectives";
import { CoinGlyph } from "../components/Coins";
import { packArt } from "../components/PackView";
import "./objectives.css";

/** Up to this target, the gauge is cut into one piece per step. */
const PIECES = 8;

/** A gauge like a scoreboard's: its pieces light up one after the other from `from` to `progress`. */
export function Gauge({ progress, target, from = progress }: { progress: number; target: number; from?: number }) {
  const pieces = target <= PIECES ? target : 1;
  return (
    <span className="gauge" aria-hidden="true">
      {Array.from({ length: pieces }, (_, i) => {
        const share = (n: number) => Math.min(1, Math.max(0, (n / target) * pieces - i));
        const gain = share(progress) - share(from);
        return (
          <i key={i}>
            <b
              data-moves={gain > 0 || undefined}
              style={{ "--from": share(from), "--to": share(progress), "--i": i - Math.floor((from / target) * pieces) } as CSSProperties}
            />
          </i>
        );
      })}
    </span>
  );
}

/** What an objective pays: coins, or a pack. */
export function RewardView({ reward }: { reward: Objective["reward"] }) {
  return (
    <span className="reward">
      {reward.coins > 0 && (
        <span className="reward-coins display num">
          +{reward.coins}
          <CoinGlyph />
          <span className="sr-only"> pièces</span>
        </span>
      )}
      {reward.pack && (
        <span className="reward-pack">
          <img src={packArt(reward.pack)} alt="" draggable={false} />
          <span className="display">{PACKS[reward.pack].name.replace(/^Pack /, "")}</span>
          <span className="sr-only"> pack</span>
        </span>
      )}
    </span>
  );
}

export interface ObjectiveRowProps {
  objective: Objective;
  /** Where it stood before: the gauge fills from there. */
  from?: number;
  /** Its place in the list, for the arrival. */
  order?: number;
  /** What stands on the right: the reward, the button that takes it, a stamp. */
  children: ReactNode;
}

export function ObjectiveRow({ objective: o, from, order = 0, children }: ObjectiveRowProps) {
  return (
    <li
      className="obj" data-done={o.progress >= o.target || undefined} data-claimed={o.claimed || undefined}
      style={{ "--order": order } as CSSProperties}
    >
      <div className="obj-body">
        <p className="obj-label display">{o.label}</p>
        <div className="obj-progress">
          <Gauge progress={o.progress} target={o.target} from={from} />
          <span className="obj-count display num">{o.progress} / {o.target}</span>
        </div>
      </div>
      <div className="obj-side">{children}</div>
    </li>
  );
}
