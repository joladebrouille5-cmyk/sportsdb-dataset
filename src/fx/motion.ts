import type { Transition } from "motion/react";
import { useSyncExternalStore } from "react";
import { useGame } from "../core/store";

/**
 * Springs with a mass, so things move like objects rather than on a timer. The damping ratio
 * (damping / 2√(stiffness × mass)) sets the character: below 1 it overshoots, the lower the more.
 */
export const spring = {
  /** Buttons, toggles, sheets: quick, a hair of overshoot (ratio 0.76, settled in about 0.24 s). */
  ui: { type: "spring", stiffness: 500, damping: 34, mass: 1 },
  /** Cards: heavier, they land with a small bounce (ratio 0.61, about 9 % overshoot). */
  card: { type: "spring", stiffness: 300, damping: 23, mass: 1.2 },
  /** Slow settling and drifts: gentle, no visible bounce (ratio 0.95). */
  soft: { type: "spring", stiffness: 80, damping: 17, mass: 1 },
} as const satisfies Record<string, Transition>;

/** Tween durations in seconds. */
export const dur = { fast: 0.16, base: 0.28, slow: 0.6 } as const;

const asked = () => window.matchMedia("(prefers-reduced-motion: reduce)");
function watch(changed: () => void): () => void {
  const query = asked();
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

/** The phone's own setting, followed while the game runs: motion/react reads it once, when a screen is mounted. */
export function usePhoneReducedMotion(): boolean {
  return useSyncExternalStore(watch, () => asked().matches);
}

/** True when the in-game setting or the phone asks for reduced motion. */
export function useReducedMotion(): boolean {
  const system = usePhoneReducedMotion();
  const setting = useGame((s) => s.save.settings.reduceMotion);
  return setting || system;
}
