import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { CrestView } from "../components/CrestView";
import type { BugSide } from "../components/ScoreBug";
import "./slate.css";

/** The board between two parts of a match, and at its end: two halves in the clubs' colours close over the picture. */
export function Slate({ word, home, away, score }: { word: string; home: BugSide; away: BugSide; score: [number, number] }) {
  const reduce = useReducedMotion();
  const half = (from: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: dur.fast } }
      : {
          initial: { x: `${from * 104}%` }, animate: { x: 0 },
          exit: { x: `${from * 104}%`, transition: { duration: dur.base, ease: "easeIn" as const } },
          transition: { ...spring.card, damping: 30 },
        };
  const rise = (delay: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 26 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, transition: { duration: dur.fast } },
    transition: { ...spring.card, delay: reduce ? 0 : delay },
  });
  return (
    <div className="slate" data-bleed="" aria-hidden="true">
      {([home, away] as const).map(({ colours }, i) => (
        <motion.i key={i} className="slate-half" data-side={i} style={{ "--club": colours.main, "--club-trim": colours.trim } as CSSProperties} {...half(i ? 1 : -1)} />
      ))}
      <motion.p className="slate-word display" {...rise(0.16)}>{word}</motion.p>
      <motion.div className="slate-score" {...rise(0.22)}>
        <CrestView crest={home.crest} size={76} />
        {([home, away] as const).map(({ colours }, i) => (
          <b key={i} className="display" style={{ "--club-ink": colours.ink } as CSSProperties}>{score[i]}</b>
        ))}
        <CrestView crest={away.crest} size={76} />
      </motion.div>
    </div>
  );
}
