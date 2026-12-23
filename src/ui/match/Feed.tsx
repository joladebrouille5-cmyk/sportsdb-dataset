import { AnimatePresence, motion } from "motion/react";
import { memo, type CSSProperties } from "react";
import type { Crest } from "../../club/crest";
import type { Card } from "../../data/catalog";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { CrestView } from "../components/CrestView";
import { useNaturalLimit } from "../screens/naturalLimit";
import type { SideColours } from "./colours";
import { minuteLabel } from "./minutes";
import "./feed.css";

/** A moment of the match worth a line. */
export interface Highlight {
  key: string;
  /** Home, away, or nobody's. */
  side: 0 | 1 | null;
  min: number;
  label: string;
  text: string;
  card: Card | null;
  /** The player who leaves, for a change. */
  out?: Card | null;
  /** The card shown by the referee. */
  shown?: "jaune" | "rouge";
  big?: boolean;
}

/**
 * The band under the picture: one moment at a time, with the player's picture coming out of its frame, the minute, his
 * name and the commentary. It stays until the next one. For any sport told by its players.
 */
export const Feed = memo(function Feed({ item, crests, colours }: {
  item: Highlight | null;
  crests: [Crest, Crest];
  colours: [SideColours, SideColours];
}) {
  const reduce = useReducedMotion();
  return (
    <div className="feed" aria-hidden="true">
      <AnimatePresence initial={false}>
        {item && <Band key={item.key} item={item} crests={crests} colours={colours} reduce={reduce} />}
      </AnimatePresence>
    </div>
  );
});

function Band({ item, crests, colours, reduce }: {
  item: Highlight; crests: [Crest, Crest]; colours: [SideColours, SideColours]; reduce: boolean;
}) {
  const limit = useNaturalLimit();
  const { side, card, out, text, label, min, shown } = item;
  // Each club speaks from its own edge of the screen.
  const from = side === 1 ? 1 : -1;
  const club = side === null ? undefined : { "--club": colours[side].main, "--club-ink": colours[side].ink, "--club-trim": colours[side].trim };
  const slide = (x: string, delay = 0) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: dur.fast } }
      : { initial: { x }, animate: { x: 0 }, transition: { ...spring.card, delay } };
  const rise = (delay: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: dur.fast } }
      : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { ...spring.ui, delay } };
  return (
    <motion.div
      className="feed-band"
      data-side={side ?? "none"}
      style={club as CSSProperties | undefined}
      exit={reduce ? { opacity: 0 } : { x: `${from * -104}%` }}
      transition={{ duration: dur.fast, ease: "easeIn" }}
    >
      <motion.div className="feed-back" {...slide(`${from * 104}%`)} />
      <motion.div className="feed-slab" {...slide(`${from * 160}%`, 0.03)}>
        {!card && (side === null ? <Two crests={crests} /> : <CrestView crest={crests[side]} size={72} />)}
      </motion.div>
      {card && (
        <motion.div className="feed-player" data-bleed="" {...slide(`${from * 130}%`, 0.07)}>
          <img src={card.img} alt="" draggable={false} {...limit} />
        </motion.div>
      )}
      <div className="feed-words">
        <motion.p className="feed-head" {...rise(0.12)}>
          <b className="feed-minute display">{minuteLabel(min)}</b>
          {shown && <i className="feed-shown" data-color={shown} />}
          <span className="feed-label">{label}</span>
        </motion.p>
        {card && (
          <motion.p className="feed-name display display-line" {...rise(0.16)}>
            {card.short}
            {out && <small>remplace {out.short}</small>}
          </motion.p>
        )}
        <motion.p className="feed-text" data-alone={!card || undefined} {...rise(0.2)}>{text}</motion.p>
      </div>
    </motion.div>
  );
}

const Two = ({ crests }: { crests: [Crest, Crest] }) => (
  <>
    <CrestView crest={crests[0]} size={48} />
    <CrestView crest={crests[1]} size={48} />
  </>
);
