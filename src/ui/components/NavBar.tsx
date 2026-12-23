import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useNav, type TabId } from "../../app/nav";
import { haptic } from "../../fx/haptics";
import { spring } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { usePressed } from "./Button";
import "./components.css";

/*
 * Icons drawn for the game on a 24 px grid: straight strokes and bias cuts like the rest of the interface. The
 * .ic-body shape fills in for the current tab and its .ic-cut details are then drawn in ink, cut into it.
 */
const ICONS: Record<TabId, ReactNode> = {
  // The club's crest: a shield with its star.
  hub: (
    <>
      <path className="ic-body" d="M4.5 3.5h15V11c0 4.8-3.1 8-7.5 9.7-4.4-1.7-7.5-4.9-7.5-9.7z" />
      <path className="ic-star" d="m12 6.6 1.35 2.9 3.15.4-2.3 2.15.6 3.15L12 13.65 9.2 15.2l.6-3.15L7.5 9.9l3.15-.4z" />
    </>
  ),
  // The team: a shirt.
  squad: (
    <>
      <path
        className="ic-body"
        d="M8.5 3.5 3.5 6l-1 4.8 3.2.7v9h12.6v-9l3.2-.7-1-4.8-5-2.5c-.6 1.5-1.9 2.4-3.5 2.4S9.1 5 8.5 3.5z"
      />
      <path className="ic-cut" d="M9.5 11.5h5" />
    </>
  ),
  // The shop: a sealed pack, crimped at both ends, a diamond on its face.
  store: (
    <>
      <path className="ic-body" d="M5.5 5 7.7 3l2.1 2L12 3l2.2 2 2.1-2 2.2 2v14l-2.2 2-2.1-2-2.2 2-2.2-2-2.1 2-2.2-2z" />
      <path className="ic-cut" d="m12 9 2.6 3.5L12 16l-2.6-3.5z" />
    </>
  ),
  // The collection: two cards of the game's shape, one behind the other.
  collection: (
    <>
      <path className="ic-back" d="M9.5 6.5v-3h7l2 2v12h-2.5" />
      <path className="ic-body" d="M7.5 8.5h6l2 2v10h-10v-10z" />
    </>
  ),
  // The season: a cup with angular handles.
  season: (
    <>
      <path className="ic-body" d="M7 3.5h10V9c0 3.3-2.2 5.5-5 5.5S7 12.3 7 9z" />
      <path className="ic-line" d="M7 5.5H4V8l3 3m10-5.5h3V8l-3 3m-5 3.5v3m-4 3h8l-1-3H9z" />
    </>
  ),
};

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "hub", label: "Club" },
  { id: "squad", label: "Équipe" },
  { id: "store", label: "Boutique" },
  { id: "collection", label: "Collection" },
  { id: "season", label: "Saison" },
];

export interface NavBarProps {
  current: TabId;
  /** Called instead of changing screens: for the Kit, which shows the bar without leaving. */
  onSelect?: (tab: TabId) => void;
}

/**
 * The five tabs at the bottom of the main screens. The current one is marked by the sport's bar above it, which
 * slides from tab to tab, and by its icon filling in; no glow. Clears the system navigation bar.
 */
export function NavBar({ current, onSelect }: NavBarProps) {
  const go = useNav((s) => s.go);
  const index = Math.max(0, TABS.findIndex((t) => t.id === current));
  const select = (tab: TabId) => {
    sound.play("tap", { volume: 0.8 });
    haptic("selection");
    if (tab === current) return;
    if (onSelect) onSelect(tab);
    else go({ t: "tab", tab });
  };
  return (
    <nav className="navbar mat-glass" aria-label="Menu principal">
      <motion.span
        className="navbar-mark"
        aria-hidden="true"
        initial={false}
        animate={{ x: `${index * 100}%` }}
        transition={spring.ui}
      />
      {TABS.map((t) => (
        <NavTab key={t.id} id={t.id} label={t.label} current={t.id === current} onSelect={select} />
      ))}
    </nav>
  );
}

function NavTab({ id, label, current, onSelect }: { id: TabId; label: string; current: boolean; onSelect: (t: TabId) => void }) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="navbar-tab"
      aria-current={current ? "page" : undefined}
      onClick={() => onSelect(id)}
      {...pressed}
    >
      <svg className="navbar-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        {ICONS[id]}
      </svg>
      <span className="navbar-label">{label}</span>
    </button>
  );
}
