import { memo } from "react";
import type { TacticId } from "../../../match/sports/foot/types";
import type { SideColours } from "../colours";
import "./tactic-board.css";

type P = readonly [x: number, y: number];
/** The ten outfield players seen from above, attacking to the right, and what each plan asks of them. */
const PLANS: Record<TacticId, { players: P[]; block: string; runs: string[] }> = {
  // The whole team up the pitch, on the ball.
  pressing: {
    players: [[46, 12], [42, 27], [42, 45], [46, 60], [62, 16], [59, 36], [62, 56], [80, 17], [84, 36], [80, 55]],
    block: "M46 12 80 17 84 36 80 55 46 60 42 45 42 27Z",
    runs: ["M85 19 L96 27", "M89 36 L100 36", "M85 53 L96 45"],
  },
  // Two lines close together, in the middle.
  equilibre: {
    players: [[27, 12], [24, 28], [24, 44], [27, 60], [47, 12], [45, 28], [45, 44], [47, 60], [66, 27], [66, 45]],
    block: "M27 12 47 12 66 27 66 45 47 60 27 60 24 44 24 28Z",
    runs: ["M72 27 L82 27", "M72 45 L82 45"],
  },
  // Low, then one long run into the space left behind.
  contre: {
    players: [[17, 14], [14, 28], [14, 44], [17, 58], [30, 16], [28, 30], [28, 42], [30, 56], [42, 27], [44, 46]],
    block: "M17 14 30 16 42 27 44 46 30 56 17 58 14 44 14 28Z",
    runs: ["M49 25 C64 12 78 14 96 27"],
  },
};

/** A plan on the coach's board: the team's shape, and where it goes. */
export const TacticBoard = memo(function TacticBoard({ tactic, colours }: { tactic: TacticId; colours: SideColours }) {
  const { players, block, runs } = PLANS[tactic];
  return (
    <svg className="board" viewBox="0 0 108 72" aria-hidden="true">
      <rect className="board-grass" width="108" height="72" />
      <path className="board-mown" d="M12 0h12v72H12zM36 0h12v72H36zM60 0h12v72H60zM84 0h12v72H84z" />
      <path className="board-chalk" d="M54 0V72M0 18H13V54H0M108 18H95V54H108M0 28H5V44H0M108 28H103V44H108" />
      <circle className="board-chalk" cx="54" cy="36" r="10" />
      <path className="board-block" d={block} />
      {runs.map((d) => (
        <g key={d} className="board-run">
          <path d={d} />
          <path className="board-tip" d={tip(d)} />
        </g>
      ))}
      {players.map(([x, y]) => (
        <circle key={`${x},${y}`} className="board-player" cx={x} cy={y} r="3.1" fill={colours.main} stroke={colours.trim} />
      ))}
    </svg>
  );
});

/** The head of an arrow, along the last stretch of its path. */
function tip(d: string): string {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const [x0, y0, x, y] = n.slice(-4) as [number, number, number, number];
  const a = Math.atan2(y - y0, x - x0);
  const wing = (turn: number) => `${(x - Math.cos(a + turn) * 5).toFixed(1)} ${(y - Math.sin(a + turn) * 5).toFixed(1)}`;
  return `M${wing(0.6)} L${x} ${y} L${wing(-0.6)}`;
}
