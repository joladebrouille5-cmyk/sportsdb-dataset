import { useEffect, useRef, useState } from "react";
import { reducedMotion } from "./labels";

/**
 * Motion language of the app: a live multi-sport broadcast. Its signature is the "stinger", four bands in the
 * colours of the four sports (football green, basketball orange, MMA red, wrestling blue) that sweep across the
 * screen between two screens, the way a TV channel cuts to a replay. Numbers roll like a scoreboard, banners
 * slide in like lower thirds. Everything here is skipped or made instant under prefers-reduced-motion.
 */

export const SPORT_BANDS = ["#2f9e4f", "#e0701f", "#c8272f", "#2a62d6"];

/** Time the stinger needs to cover the screen: swap the content then. */
export const STINGER_COVER_MS = 400;
const STINGER_MS = 860;

/** Full-screen broadcast wipe. Renders while `run` is set; `label` rides on the dark band in the middle. */
export function Stinger({ run, label }: { run: number; label?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!run) return;
    setShown(run);
    const t = window.setTimeout(() => setShown(0), STINGER_MS);
    return () => window.clearTimeout(t);
  }, [run]);
  if (!shown) return null;
  return (
    <div className="stinger" key={shown} aria-hidden="true">
      {SPORT_BANDS.map((c, i) => (
        <i key={c} style={{ background: c, animationDelay: `${i * 30}ms`, top: `${i * 25}%` }} />
      ))}
      <b>
        <span>{label}</span>
      </b>
    </div>
  );
}

/** Number that rolls from its previous value to the new one, like a scoreboard. */
export function useTween(value: number, ms = 450): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value || reducedMotion()) {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - k) ** 3;
      const v = Math.round(start + (value - start) * e);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

/** A rolling number that also "bumps" (CSS class) each time its value changes. */
export function Count({ value, className = "", ms }: { value: number; className?: string; ms?: number }) {
  const v = useTween(value, ms);
  const [bump, setBump] = useState(0);
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current !== value) setBump((b) => b + 1);
    prev.current = value;
  }, [value]);
  return (
    <span key={bump} className={`count ${bump ? "bump" : ""} ${className}`}>
      {v}
    </span>
  );
}

/** News ticker along the bottom of a screen, like a sports channel. Duplicated once so the loop is seamless. */
export function Ticker({ items }: { items: string[] }) {
  if (!items.length) return null;
  const row = items.map((t, i) => (
    <span key={i}>
      <i className="tick-dot" />
      {t}
    </span>
  ));
  return (
    <div className="ticker" role="group" aria-label={items.join(". ")}>
      <b className="ticker-tag">
        <i className="live-dot" />
        Direct
      </b>
      <div className="ticker-track" style={{ animationDuration: `${Math.max(14, items.join("").length * 0.22)}s` }} aria-hidden="true">
        {row}
        {row}
      </div>
    </div>
  );
}
