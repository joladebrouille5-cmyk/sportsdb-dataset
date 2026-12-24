import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import "./coach.css";

/** The four lessons of a first match, each said once. */
export const COACH = {
  remplacer: "Touche un joueur pour le remplacer.",
  collectif: "Même club, même pays, même championnat\u00a0: le collectif monte.",
  tactique: "Choisis ton plan avant le coup d’envoi.",
  decision: "Le chrono tourne\u00a0: touche ton choix.",
} as const;
export type CoachId = keyof typeof COACH;

export const coachKey = (id: CoachId) => `repere:${id}`;

/** The mark on view: never two at once. */
const useOnView = create<{ id: CoachId | null }>(() => ({ id: null }));

/** A touch this soon after a mark has appeared was already on its way: it does not close what was not read. */
const UNREAD_MS = 250;
/** A mark left on view this long before its screen goes has been read. */
const READ_MS = 1200;
/** Between the plate and what it points at, and between the plate and the sides of the screen. */
const GAP = 12;
const EDGE = 12;

export interface CoachMarkProps {
  id: CoachId;
  /** What it points at is there and ready to be touched. */
  when: boolean;
  /** The element pointed at; it stays usable. */
  target: () => Element | null | undefined;
  side: "above" | "below";
  /** Milliseconds after `when` before it shows. */
  delay?: number;
}

/**
 * One short sentence pointing at a real element of the screen. Nothing is darkened or blocked: the plate takes no
 * touch, and touching anywhere closes it, for good.
 */
export function CoachMark({ id, when, target, side, delay = 500 }: CoachMarkProps) {
  const seen = useGame((s) => s.save.seen.includes(coachKey(id)));
  const free = useOnView((s) => s.id === null || s.id === id);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!when || seen || !free) return;
    let since = 0;
    const read = () => {
      const { save, update } = useGame.getState();
      if (!save.seen.includes(coachKey(id))) update((s) => ({ ...s, seen: [...s.seen, coachKey(id)] }));
    };
    const close = (e: PointerEvent) => {
      if (performance.now() - since < UNREAD_MS) return;
      // What is touched answers for itself; the bare screen answers here.
      if (!(e.target as Element).closest?.("button, input, [role='dialog']")) {
        sound.play("back", { volume: 0.5 });
        haptic("selection");
      }
      read();
      setOn(false);
    };
    const timer = setTimeout(() => {
      if (!target()) return;
      since = performance.now();
      useOnView.setState({ id });
      setOn(true);
      sound.play("swap", { volume: 0.35, rate: 1.25 });
      haptic("light");
      window.addEventListener("pointerdown", close, true);
    }, delay);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", close, true);
      if (since === 0) return;
      if (performance.now() - since > READ_MS) read();
      useOnView.setState({ id: null });
      setOn(false);
    };
  }, [when, seen, free]);

  return on && when && !seen ? <Plate text={COACH[id]} target={target} side={side} /> : null;
}

function Plate({ text, target, side }: { text: string; target: CoachMarkProps["target"]; side: "above" | "below" }) {
  const box = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  // Follows its element: a screen still settling, a list that scrolls.
  useLayoutEffect(() => {
    let frame = 0;
    let was = "";
    const place = () => {
      const el = box.current!;
      const at = target()?.getBoundingClientRect();
      if (at && at.width > 0) {
        const width = el.offsetWidth;
        const centre = at.left + at.width / 2;
        const left = Math.min(window.innerWidth - width - EDGE, Math.max(EDGE, centre - width / 2));
        const y = side === "below" ? at.bottom + GAP : window.innerHeight - at.top + GAP;
        const now = `${left}|${y}|${centre}`;
        if (now !== was) {
          was = now;
          el.style.left = `${left}px`;
          el.style[side === "below" ? "top" : "bottom"] = `${y}px`;
          el.style.setProperty("--aim", `${Math.min(width - 16, Math.max(16, centre - left))}px`);
          el.dataset.placed = "";
        }
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, []);

  return createPortal(
    <div ref={box} className="coach" data-side={side} role="status">
      <motion.div
        className="coach-rise"
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: side === "below" ? 14 : -14, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={reduce ? { duration: dur.fast } : spring.card}
      >
        <p className="coach-plate">
          <span className="tick" aria-hidden="true" />
          {text}
        </p>
        <i className="coach-arrow" aria-hidden="true" />
      </motion.div>
    </div>,
    document.body,
  );
}
