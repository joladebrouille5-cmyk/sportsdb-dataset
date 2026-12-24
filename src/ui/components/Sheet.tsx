import { AnimatePresence, motion, preloadFeatures, useDragControls, type PanInfo } from "motion/react";
import { useEffect, useId, useRef, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { haptic } from "../../fx/haptics";
import { spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { usePressed } from "./Button";
import "./components.css";

// Motion fetches its drag code on first use; fetched now, the first drag of a sheet is not missed.
void preloadFeatures().catch(() => {});

/** Close handlers of the open sheets, the most recent last: the Android back button closes that one first. */
const openSheets: Array<() => void> = [];

export function hasOpenSheet(): boolean {
  return openSheets.length > 0;
}

/** Asks the most recently opened sheet to close; false when none is open. */
export function closeTopSheet(): boolean {
  const close = openSheets[openSheets.length - 1];
  close?.();
  return close !== undefined;
}

/**
 * Puts something open on top of what the Android back button closes before it leaves the screen: a sheet, or a
 * screen's own search field. Returns what takes it off again.
 */
export function closeOnBack(close: () => void): () => void {
  openSheets.push(close);
  return () => {
    const i = openSheets.lastIndexOf(close);
    if (i >= 0) openSheets.splice(i, 1);
  };
}

/** A drag down past this share of the sheet's height, or a flick faster than this, closes it. */
const CLOSE_SHARE = 0.3;
const CLOSE_SPEED = 600;

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** This close is the answer to a gesture that has its own sound and vibration: the sheet adds none. */
  silentClose?: boolean;
  children: ReactNode;
}

/**
 * Panel that slides up from the bottom of the phone, above every screen. Closed by dragging it down, by the
 * scrim, by its close button, by Escape or by the Android back button; the content stays clear of the system bar.
 */
export function Sheet({ open, onClose, title, silentClose = false, children }: SheetProps) {
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const titleId = useId();
  const panel = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closePress = usePressed();

  // Opening and closing are gestures too: the slide of a card, a light tap in the hand.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (!open && silentClose) return;
    sound.play("swap", open ? { volume: 0.8 } : { volume: 0.55, rate: 0.88 });
    haptic(open ? "light" : "selection");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => onCloseRef.current();
    const off = closeOnBack(close);
    const before = document.activeElement as HTMLElement | null;
    panel.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openSheets[openSheets.length - 1] === close) close();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      off();
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const startDrag = (e: PointerEvent) => {
    if (!(e.target as Element).closest("button")) drag.start(e);
  };

  const endDrag = (_: unknown, info: PanInfo) => {
    const height = panel.current?.offsetHeight ?? 1;
    if (info.offset.y > height * CLOSE_SHARE || info.velocity.y > CLOSE_SPEED) onCloseRef.current();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div key="sheet" className="sheet-layer">
          <motion.div
            className="sheet-scrim"
            onClick={() => onCloseRef.current()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: reduce ? 0 : 0.24 }}
          />
          <motion.section
            ref={panel}
            className="sheet mat-ink grain"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%", transition: { duration: reduce ? 0 : 0.22, ease: [0.4, 0, 1, 1] } }}
            transition={spring.ui}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 1 }}
            onDragEnd={endDrag}
          >
            <header className="sheet-head" onPointerDown={startDrag}>
              <span className="sheet-grip" aria-hidden="true" />
              <h2 id={titleId} className="sheet-title display">
                <span className="tick" aria-hidden="true" />
                <span className="sheet-title-text display-line">{title}</span>
              </h2>
              <button
                type="button"
                className="sheet-close"
                aria-label="Fermer"
                onClick={() => onCloseRef.current()}
                {...closePress}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M6 6 18 18M18 6 6 18" />
                </svg>
              </button>
            </header>
            <div className="sheet-body">{children}</div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
