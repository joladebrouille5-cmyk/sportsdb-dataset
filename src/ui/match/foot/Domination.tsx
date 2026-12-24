import { motion } from "motion/react";
import { memo, type CSSProperties, type RefObject } from "react";
import { spring, useReducedMotion } from "../../../fx/motion";
import type { LiveStats } from "../../../match/sports/foot/types";
import type { SideColours } from "../colours";
import "./domination.css";

/** A goal or a red card, on the line of the match. */
export interface Mark { key: string; side: 0 | 1; min: number; kind: "but" | "rouge" }

const QUARTERS = 6;
/** An event of the 23rd minute is seen when the clock says 22 and a half (script.ts). */
const SEEN = 0.5;
/** Where a minute stands on the line, in percent; stoppage time stays at its end. */
export const along = (minute: number): number => (Math.min(90, minute) / 90) * 100;

/** Puts the playhead of a line at a minute, at every picture: the two boxes that move, and nothing else to work out. */
export function playheadAt(line: HTMLElement | null, minute: number): void {
  if (!line) return;
  const move = `translateX(${along(minute).toFixed(3)}cqw)`;
  for (const el of line.querySelectorAll<HTMLElement>("[data-playhead]")) el.style.transform = move;
}

/**
 * Football's own: the match on one line, quarter by quarter. Above it the home club, below it the visitor: the taller the
 * column, the more that side was on top. Then possession and shots. The match itself moves the playhead (`playheadAt`):
 * nothing is on view past it.
 */
export const Domination = memo(function Domination({ quarters, marks, stats, colours, line }: {
  /** From -1 (away) to 1 (home); the last one is the quarter under way. */
  quarters: number[];
  marks: Mark[];
  stats: LiveStats;
  colours: [SideColours, SideColours];
  line: RefObject<HTMLDivElement>;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="domination" style={{ "--home": colours[0].main, "--home-trim": colours[0].trim, "--away": colours[1].main, "--away-trim": colours[1].trim } as CSSProperties}>
      <div className="domination-line" ref={line}>
        <div className="domination-past" data-bleed="">
          {Array.from({ length: QUARTERS }, (_, i) => {
            const m = quarters[i] ?? 0;
            return (
              <span key={i} className="domination-quarter">
                <motion.i
                  data-side={m >= 0 ? 0 : 1}
                  initial={false}
                  animate={{ scaleY: i < quarters.length ? 0.12 + 0.88 * Math.abs(m) : 0 }}
                  transition={reduce ? { duration: 0 } : spring.soft}
                />
              </span>
            );
          })}
          <i className="domination-cover" data-playhead="" />
        </div>
        <i className="domination-half" />
        {marks.map(({ key, side, min, kind }) => (
          <motion.i
            key={key}
            className="domination-mark"
            data-side={side}
            data-kind={kind}
            style={{ left: `${along(min - SEEN)}%` }}
            initial={reduce ? { opacity: 0 } : { scale: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={spring.card}
          />
        ))}
        <i className="domination-head" data-playhead="" />
      </div>
      <dl className="domination-stats">
        <Stat label="Possession" pair={stats.possession} unit="%" />
        <Stat label="Tirs" pair={stats.shots} />
        <Stat label="Cadrés" pair={stats.onTarget} />
      </dl>
    </div>
  );
});

function Stat({ label, pair: [a, b], unit = "" }: { label: string; pair: [number, number]; unit?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className="num" aria-label={`${a}${unit} à ${b}${unit}`}>
        <b data-ahead={a > b || undefined}>{a}{unit}</b>
        <b data-ahead={b > a || undefined}>{b}{unit}</b>
      </dd>
    </div>
  );
}
