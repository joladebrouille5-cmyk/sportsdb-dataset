import type { ReactNode } from "react";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { usePressed } from "./Button";
import "./components.css";

export interface TopBarProps {
  title: string;
  onBack?: () => void;
  /** Coins, a filter, a count: kept on the right, never squeezed. */
  right?: ReactNode;
}

/** The screen's title, set like a broadcast caption over the backdrop. */
export function TopBar({ title, onBack, right }: TopBarProps) {
  const backPress = usePressed();
  const back = () => {
    sound.play("back");
    haptic("selection");
    onBack?.();
  };
  return (
    <header className={onBack ? "topbar topbar--back" : "topbar"}>
      {onBack && (
        <button type="button" className="topbar-back" aria-label="Retour" onClick={back} {...backPress}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M14.5 4.5 7 12l7.5 7.5" />
          </svg>
        </button>
      )}
      {/* Keyed by the title: a new title wipes in again. */}
      <h1 key={title} className="topbar-title display display-line">
        {title}
      </h1>
      {right !== undefined && <div className="topbar-right">{right}</div>}
    </header>
  );
}
