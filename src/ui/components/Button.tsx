import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { haptic as vibrate, type Haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound, type Sfx } from "../../fx/sound";
import "./components.css";

export type ButtonKind = "primary" | "secondary" | "quiet";

export interface ButtonProps {
  /** Gold is for the main action of the screen only. */
  kind: ButtonKind;
  size?: "m" | "l";
  sfx?: Sfx;
  haptic?: Haptic;
  onPress: () => void;
  /** Still answers a press, with a refusal: a short « non », a buzz and a shake. */
  disabled?: boolean;
  /** Called on that refusal, to say why. */
  onRefused?: () => void;
  /** Placement only (width, margins); the look belongs to the kind. */
  className?: string;
  children: ReactNode;
}

/** How a press sounds and feels when the caller does not say: the gold action is the weightiest. */
const FEEL: Record<ButtonKind, { sfx: Sfx; volume: number; haptic: Haptic }> = {
  primary: { sfx: "confirm", volume: 1, haptic: "medium" },
  secondary: { sfx: "tap", volume: 1, haptic: "light" },
  quiet: { sfx: "tap", volume: 0.6, haptic: "selection" },
};

const SHAKE: Keyframe[] = [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` }));

/**
 * Pressed look while a finger is down, set from pointer events: on a phone :active waits to know whether the
 * touch is a scroll, and the press would show late.
 */
export function usePressed(enabled = true) {
  const [pressed, setPressed] = useState(false);
  const release = () => setPressed(false);
  return {
    "data-pressed": (enabled && pressed) || undefined,
    onPointerDown: (e: PointerEvent) => {
      if (e.button === 0) setPressed(true);
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
  };
}

export function Button({ kind, size = "m", sfx, haptic, onPress, disabled = false, onRefused, className, children }: ButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const pressed = usePressed(!disabled);

  const activate = () => {
    if (disabled) {
      sound.play("error");
      vibrate("warning");
      // A Web Animation leaves no inline style behind, so the pressed scale still applies afterwards.
      if (!reduce) ref.current?.animate(SHAKE, { duration: 380, easing: "ease-out" });
      onRefused?.();
      return;
    }
    const feel = FEEL[kind];
    sound.play(sfx ?? feel.sfx, { volume: sfx ? 1 : feel.volume });
    vibrate(haptic ?? feel.haptic);
    onPress();
  };

  return (
    <button
      ref={ref}
      type="button"
      className={["btn", `btn--${kind}`, `btn--${size}`, className].filter(Boolean).join(" ")}
      aria-disabled={disabled || undefined}
      onClick={activate}
      {...pressed}
    >
      <span className={kind === "primary" && !disabled ? "btn-face mat-gold" : "btn-face cut-line"} aria-hidden="true" />
      <span className="btn-label display-line">{children}</span>
    </button>
  );
}
