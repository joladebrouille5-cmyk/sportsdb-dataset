import { tabOf, type Screen, type TabId } from "./nav";

/*
 * Which screens are in the page as the player goes from one to the next (Stage.tsx draws them). Pure: everything is
 * decided here, from what was asked and how far the last screen had come.
 */

/** 1 forward, -1 back, 0 another tab. */
export type Dir = 1 | -1 | 0;

/** A screen as it is asked for: `key` changes with every screen. */
export interface Layer<S> {
  key: string;
  screen: S;
}

/** A screen in the page. */
export interface Shown<S> extends Layer<S> {
  /** Its own number, never given twice: two screens may share a key, one leaving while the other comes. */
  n: number;
  /** The way it came in. */
  dir: Dir;
}

export interface StageState<S> {
  /** The screen being left, in full view under `top` until that one has entered. */
  under: Shown<S> | null;
  /** The screen asked for. */
  top: Shown<S>;
  /** How far `top` has come: built out of sight, coming in, in place. */
  phase: "waiting" | "entering" | "there";
  /** A screen turned back while it was coming in: it goes away again, over `top`. */
  leaving: Shown<S> | null;
  /** The last number given. */
  serial: number;
}

export function initStage<S>(layer: Layer<S>): StageState<S> {
  return { under: null, top: { ...layer, n: 1, dir: 1 }, phase: "there", leaving: null, serial: 1 };
}

/** The player goes to `layer`. The same state comes back when that is where they already are. */
export function navigate<S>(state: StageState<S>, layer: Layer<S>, dir: Dir): StageState<S> {
  const { under, top, phase } = state;
  if (layer.key === top.key) {
    return layer.screen === top.screen ? state : { ...state, top: { ...top, screen: layer.screen } };
  }
  // Back to the screen still underneath: it has not moved, so only what was coming in has to go.
  if (under && layer.key === under.key && layer.screen === under.screen) {
    return { ...state, under: null, top: under, phase: "there", leaving: phase === "entering" ? top : null };
  }
  const serial = state.serial + 1;
  return {
    // A screen that has started to enter is on view: it is the one left. A waiting one was never seen.
    under: phase === "waiting" && under ? under : top,
    top: { ...layer, n: serial, dir },
    phase: "waiting",
    leaving: null,
    serial,
  };
}

/** Screen `n` is built and painted: it starts to enter. */
export function entering<S>(state: StageState<S>, n: number): StageState<S> {
  return state.top.n === n && state.phase === "waiting" ? { ...state, phase: "entering" } : state;
}

/** Screen `n` is in place: what was under it goes. */
export function entered<S>(state: StageState<S>, n: number): StageState<S> {
  return state.top.n === n && state.phase === "entering" ? { ...state, under: null, phase: "there" } : state;
}

/** Screen `n`, turned back, has gone. */
export function left<S>(state: StageState<S>, n: number): StageState<S> {
  return state.leaving?.n === n ? { ...state, leaving: null } : state;
}

/** The screen on view: the one being left until the next has started to enter. */
export function onView<S>({ under, top, phase }: StageState<S>): Shown<S> {
  return phase === "waiting" && under ? under : top;
}

/**
 * The tab the bar marks, or null for no bar: that of the screen on view, except from tab to tab, where the marker
 * answers the finger at once.
 */
export function barTab(asked: Screen, seen: Screen): TabId | null {
  const next = tabOf(asked);
  return next && tabOf(seen) ? next : tabOf(seen);
}
