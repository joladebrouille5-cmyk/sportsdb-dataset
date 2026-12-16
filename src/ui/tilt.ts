/** Pointer / gyroscope driven tilt with spring smoothing. Writes CSS vars on the element:
 *  --rx --ry (deg), --tx --ty (-1..1 offset from centre), --px --py (0..100%), --pc (0..1 distance from centre). */
import { useEffect, useRef } from "react";
import { reducedMotion } from "./labels";

type Vec = { x: number; y: number };
const gyro: { v: Vec | null; base: { b: number; g: number } | null; listening: boolean } = { v: null, base: null, listening: false };

function listenGyro() {
  if (gyro.listening || typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return;
  gyro.listening = true;
  window.addEventListener("deviceorientation", (e) => {
    if (e.beta == null || e.gamma == null) return;
    if (!gyro.base) gyro.base = { b: e.beta, g: e.gamma };
    // slowly follow the way the phone is held, so the neutral position drifts with the user
    gyro.base.b += (e.beta - gyro.base.b) * 0.01;
    gyro.base.g += (e.gamma - gyro.base.g) * 0.01;
    const c = (n: number) => Math.max(-1, Math.min(1, n));
    gyro.v = { x: c((e.gamma - gyro.base.g) / 20), y: c((e.beta - gyro.base.b) / 20) };
  });
}

export interface TiltOpts {
  enabled: boolean;
  gyro?: boolean;
  idle?: boolean; // slow automatic sway (showcase)
  max?: number; // max rotation in degrees
}

export function useTilt<T extends HTMLElement>(opts: TiltOpts) {
  const ref = useRef<T>(null);
  const target = useRef<Vec | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !opts.enabled) return;
    // reduced motion: the card still follows the finger, but no gyroscope and no idle sway
    const calm = reducedMotion();
    const opts2 = calm ? { ...opts, gyro: false, idle: false } : opts;
    if (opts2.gyro) listenGyro();
    const max = opts.max ?? 16;
    let cur: Vec = { x: 0, y: 0 }, vel: Vec = { x: 0, y: 0 }, raf = 0, t0 = performance.now(), visible = true;
    // a batch can hold several entries: the last one is the current state
    const io = new IntersectionObserver((entries) => (visible = entries[entries.length - 1].isIntersecting));
    io.observe(el);
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      target.current = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 };
    };
    const leave = () => (target.current = null);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    el.addEventListener("pointerleave", leave);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      let tgt: Vec = { x: 0, y: 0 };
      if (target.current) tgt = target.current;
      else if (opts2.gyro && gyro.v) tgt = gyro.v;
      else if (opts2.idle) {
        const t = (now - t0) / 1000;
        tgt = { x: Math.sin(t * 0.9) * 0.55, y: Math.sin(t * 0.6 + 1) * 0.4 };
      }
      // spring
      for (const k of ["x", "y"] as const) {
        vel[k] += (tgt[k] - cur[k]) * 0.08;
        vel[k] *= 0.78;
        cur[k] += vel[k];
      }
      const s = el.style;
      s.setProperty("--ry", `${(cur.x * max).toFixed(2)}deg`);
      s.setProperty("--rx", `${(-cur.y * max).toFixed(2)}deg`);
      s.setProperty("--tx", cur.x.toFixed(3));
      s.setProperty("--ty", cur.y.toFixed(3));
      s.setProperty("--px", `${(50 + cur.x * 50).toFixed(1)}%`);
      s.setProperty("--py", `${(50 + cur.y * 50).toFixed(1)}%`);
      s.setProperty("--pc", Math.min(1, Math.hypot(cur.x, cur.y)).toFixed(3));
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, [opts.enabled, opts.gyro, opts.idle, opts.max]);
  return ref;
}
