import { useEffect, useRef, type KeyboardEvent } from "react";

/** Props that make a clickable div a real button for the keyboard and screen readers: Enter or Space = tap. */
export function asButton(onClick: () => void, label?: string) {
  return {
    role: "button" as const,
    tabIndex: 0,
    "aria-label": label,
    onClick,
    onKeyDown: (e: KeyboardEvent) => {
      // a key pressed inside (a real button within the card, say) is not ours
      if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      onClick();
    },
  };
}

const overlays: Array<() => void> = [];

/**
 * Closes the topmost overlay (detail sheet, zoom, "leave the match?"). True when there was one: the Android back
 * button, Escape and the top bar's arrow try this before they leave the screen.
 */
export function dismissTop(): boolean {
  const close = overlays[overlays.length - 1];
  close?.();
  return !!close;
}

/** Registers an overlay while `onClose` is given: Escape and the Android back button close the last one opened. */
export function useDismiss(onClose: (() => void) | null | undefined) {
  const latest = useRef(onClose);
  latest.current = onClose;
  const on = !!onClose;
  useEffect(() => {
    if (!on) return;
    const close = () => latest.current?.();
    overlays.push(close);
    return () => {
      const i = overlays.lastIndexOf(close);
      if (i >= 0) overlays.splice(i, 1);
    };
  }, [on]);
}
