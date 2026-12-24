import { motion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import type { Card } from "../../data/catalog";
import type { DecisionOption } from "../../match/engine";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { CoachMark } from "../coach/CoachMarks";
import { usePressed } from "../components/Button";
import { DECISION_MS } from "./player";
import { ringAt, type Question } from "./question";
import "./decision-sheet.css";

const RADIUS = 20;
const ROUND = 2 * Math.PI * RADIUS;
/** The last seconds are felt. */
const HURRY = 3;

export interface DecisionSheetProps {
  /** Its time is the match's own: it stops with the app, and while a voice reads the sheet. */
  question: Question;
  cast: Map<string, Card>;
}

/**
 * The coach has ten seconds: two or three options, each with what it changes, and a ring that empties. The one taken
 * without an answer is marked. For any sport: the players an option brings in or takes off come with it.
 */
export function DecisionSheet({ question, cast }: DecisionSheetProps) {
  const { decision } = question;
  const reduce = useReducedMotion();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const answered = useRef(false);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    let frame = 0;
    let second = DECISION_MS / 1000;
    const tick = () => {
      if (answered.current) return;
      const left = question.left();
      const { full, second: now } = ringAt(left);
      ring.current?.setAttribute("stroke-dashoffset", String(ROUND * (1 - full)));
      if (now !== second) {
        second = now;
        if (count.current) count.current.textContent = String(now);
        panel.current?.toggleAttribute("data-hurry", now <= HURRY);
        if (now <= HURRY && now > 0) {
          sound.play("tap", { volume: 0.7, rate: 0.8 });
          haptic("selection");
        }
      }
      if (left > 0) frame = requestAnimationFrame(tick);
      else choose(null);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const choose = (id: string | null) => {
    if (answered.current) return;
    answered.current = true;
    const taken = question.choose(id);
    setAnswer(taken);
    sound.play(taken === id ? "confirm" : "back");
    haptic(taken === id ? "medium" : "light");
  };

  return (
    <motion.div
      ref={panel}
      className="decision"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      initial={reduce ? { opacity: 0 } : { y: "102%" }}
      animate={reduce ? { opacity: 1 } : { y: 0 }}
      exit={reduce ? { opacity: 0 } : { y: "102%", transition: { duration: dur.base, ease: "easeIn" } }}
      transition={reduce ? { duration: dur.fast } : { ...spring.card, damping: 28 }}
    >
      <header className="decision-head">
        <h2 id={titleId} className="display">{decision.title}</h2>
        <span className="decision-ring num" aria-hidden="true">
          <svg viewBox="0 0 48 48">
            <circle cx="24" cy="24" r={RADIUS} />
            <circle ref={ring} cx="24" cy="24" r={RADIUS} strokeDasharray={ROUND} strokeDashoffset="0" />
          </svg>
          <span ref={count}>{DECISION_MS / 1000}</span>
        </span>
      </header>
      <ul className="decision-options">
        {decision.options.map((option, i) => (
          <motion.li
            key={option.id}
            initial={reduce ? false : { opacity: 0, x: -34 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...spring.card, delay: reduce ? 0 : 0.12 + i * 0.06 }}
          >
            <Option option={option} cast={cast} taken={answer === null ? null : answer === option.id} onPress={() => choose(option.id)} />
          </motion.li>
        ))}
      </ul>
      <CoachMark
        id="decision"
        when={answer === null}
        target={() => panel.current?.querySelector(".decision-ring")}
        side="above"
      />
    </motion.div>
  );
}

function Option({ option, cast, taken, onPress }: {
  option: DecisionOption; cast: Map<string, Card>; taken: boolean | null; onPress(): void;
}) {
  const pressed = usePressed(taken === null);
  const [on, off] = (option.cards ?? []).map((id) => cast.get(id));
  return (
    <button type="button" className="decision-option" data-taken={taken ?? undefined} data-players={on ? "" : undefined} onClick={onPress} {...pressed}>
      <i className="decision-back" />
      {on && (
        <span className="decision-faces" aria-hidden="true">
          {off && <Face card={off} way="off" />}
          <Face card={on} way="on" />
        </span>
      )}
      <span className="decision-words">
        <b className="display">{option.label}</b>
        <span>{option.effect}</span>
        {option.neutral && <small className="decision-neutral">Choix par défaut</small>}
      </span>
      {on && (
        <span className="decision-note">
          <b className="display note-gold">{on.note}</b>
          <small>{on.pos}</small>
        </span>
      )}
    </button>
  );
}

function Face({ card, way }: { card: Card; way: "on" | "off" }) {
  return (
    <span className="decision-face" data-way={way} data-bleed="">
      <img src={card.img} alt="" draggable={false} />
    </span>
  );
}
