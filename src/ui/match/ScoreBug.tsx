import { AnimatePresence, motion } from "motion/react";
import { memo, type CSSProperties, type RefObject } from "react";
import type { Crest } from "../../club/crest";
import { spring, useReducedMotion } from "../../fx/motion";
import { CrestView } from "../components/CrestView";
import type { SideColours } from "./colours";
import "./score-bug.css";

export interface BugSide { short: string; name: string; crest: Crest; colours: SideColours }

/**
 * The score as television shows it: crests, three letters, two figures that turn over when they change, and the clock
 * hanging under them. For any sport with two sides and a score. The clock is written by the match itself, sixty times a
 * second, in the element of `clock`. Read by screen readers through the match's own announcements.
 */
export const ScoreBug = memo(function ScoreBug({ home, away, score, clock }: {
  home: BugSide;
  away: BugSide;
  score: [number, number];
  clock: RefObject<HTMLSpanElement>;
}) {
  return (
    <div className="bug" aria-hidden="true">
      <div className="bug-bar">
        <Team side={home} />
        <span className="bug-score display">
          <Figure value={score[0]} colours={home.colours} />
          <i />
          <Figure value={score[1]} colours={away.colours} />
        </span>
        <Team side={away} mirrored />
      </div>
      <span className="bug-clock num" ref={clock}>00:00</span>
    </div>
  );
});

function Team({ side: { crest, short, colours }, mirrored }: { side: BugSide; mirrored?: boolean }) {
  return (
    <span className="bug-team" data-mirrored={mirrored || undefined} style={{ "--club": colours.main, "--club-trim": colours.trim } as CSSProperties}>
      <CrestView crest={crest} size={26} />
      <b className="display">{short}</b>
      <i className="bug-edge" />
    </span>
  );
}

function Figure({ value, colours }: { value: number; colours: SideColours }) {
  const reduce = useReducedMotion();
  return (
    <span className="bug-figure" data-bleed="" style={{ "--club": colours.main } as CSSProperties}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          initial={reduce ? { opacity: 0 } : { y: "-110%" }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: "110%" }}
          transition={reduce ? { duration: 0.16 } : spring.card}
        >
          {value}
        </motion.span>
      </AnimatePresence>
      {/* The figure that has just changed is lit in the club's colour, then goes out. */}
      {value > 0 && !reduce && <i key={`lit${value}`} className="bug-lit" />}
    </span>
  );
}
