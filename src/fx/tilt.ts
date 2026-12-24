import { Capacitor } from "@capacitor/core";
import { useEffect, type RefObject } from "react";
import { useReducedMotion } from "./motion";

/** How far something leans, each axis from −1 to 1: x when its right side goes down, y when its bottom does. */
export interface Tilt {
  x: number;
  y: number;
}

/** How the phone is held, in degrees, as `deviceorientation` says it: beta front to back, gamma side to side. */
export interface Attitude {
  beta: number;
  gamma: number;
}

const FLAT: Tilt = { x: 0, y: 0 };
/** Degrees the phone leans, from the way it is held, for a full tilt. */
const FULL_LEAN = 22;
/** Time constants in milliseconds: the tilt catches up with its target, the rest attitude with the hand. */
const CATCH_UP = 90;
const RECENTRE = 2500;

const clamp = (v: number) => Math.min(1, Math.max(-1, v));
/** Signed angle from b to a, the short way round (beta jumps from 180° to −180°). */
const between = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

/** The tilt a pointer gives to a box: flat at its centre, full on its edges and beyond. */
export function tiltFromPointer(
  x: number,
  y: number,
  box: { left: number; top: number; width: number; height: number },
): Tilt {
  if (!box.width || !box.height) return FLAT;
  return {
    x: clamp(((x - box.left) / box.width) * 2 - 1),
    y: clamp(((y - box.top) / box.height) * 2 - 1),
  };
}

/** The tilt of a phone held as `now`, compared with `rest`; `angle` is the screen's own rotation (screen.orientation). */
export function tiltFromAttitude(now: Attitude, rest: Attitude, angle = 0): Tilt {
  const side = between(now.gamma, rest.gamma) / FULL_LEAN;
  const front = between(now.beta, rest.beta) / FULL_LEAN;
  // Adding 0 turns −0 into 0.
  const lean = (x: number, y: number): Tilt => ({ x: clamp(x) + 0, y: clamp(y) + 0 });
  if (angle === 90) return lean(front, -side);
  if (angle === 180) return lean(-side, -front);
  if (angle === 270) return lean(-front, side);
  return lean(side, front);
}

/** Moves the rest attitude towards the current one: lying down on a sofa becomes the new normal in a few seconds. */
export function recentre(rest: Attitude, now: Attitude, ms: number): Attitude {
  const k = 1 - Math.exp(-ms / RECENTRE);
  return {
    beta: rest.beta + between(now.beta, rest.beta) * k,
    gamma: rest.gamma + between(now.gamma, rest.gamma) * k,
  };
}

/** One frame of the way to `target`, whatever the frame rate; returns `target` itself on arrival. */
export function approach(at: Tilt, target: Tilt, ms: number): Tilt {
  const k = 1 - Math.exp(-ms / CATCH_UP);
  const next = { x: at.x + (target.x - at.x) * k, y: at.y + (target.y - at.y) * k };
  return Math.abs(target.x - next.x) < 0.002 && Math.abs(target.y - next.y) < 0.002 ? target : next;
}

/** The CSS rotation of a tilt, `max` degrees at most on each axis. */
export function tiltTransform({ x, y }: Tilt, max: number): string {
  const deg = (v: number) => `${(v * max + 0).toFixed(2)}deg`;
  return `rotateX(${deg(-y)}) rotateY(${deg(x)})`;
}

/**
 * Leans an element with the phone (Android's orientation sensors) or, elsewhere and until a sensor answers, with the
 * pointer over its parent, which must not turn itself and carries the CSS `perspective`. Written straight to the
 * element once a frame, without a React render: its `transform`, and `--tilt-x` and `--tilt-y` (−1 to 1) for the
 * reflections inside it. Nothing happens under reduced motion.
 */
export function useTilt(
  ref: RefObject<HTMLElement | null>,
  { max = 12, enabled = true }: { max?: number; enabled?: boolean } = {},
): void {
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || reduce) return;
    return lean(el, max);
  }, [ref, max, enabled, reduce]);
}

/** Starts leaning `el`; returns what stops it and lays it flat again. */
function lean(el: HTMLElement, max: number): () => void {
  const host = el.parentElement ?? el;
  let at = FLAT;
  let target = FLAT;
  let frame = 0;
  let last = 0;

  const draw = (now: number) => {
    at = approach(at, target, now - last);
    last = now;
    el.style.transform = tiltTransform(at, max);
    el.style.setProperty("--tilt-x", at.x.toFixed(3));
    el.style.setProperty("--tilt-y", at.y.toFixed(3));
    // The loop runs only while there is a way to go.
    frame = at === target ? 0 : requestAnimationFrame(draw);
  };
  const aim = (t: Tilt) => {
    target = t;
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  let sensor = false;
  const onMove = (e: PointerEvent) => {
    if (!sensor) aim(tiltFromPointer(e.clientX, e.clientY, host.getBoundingClientRect()));
  };
  const onLeave = () => {
    if (!sensor) aim(FLAT);
  };

  let rest: Attitude | null = null;
  let read = 0;
  const onAttitude = (e: DeviceOrientationEvent) => {
    // A phone without the sensors sends one event with nothing in it.
    if (e.beta === null || e.gamma === null) return;
    const now = { beta: e.beta, gamma: e.gamma };
    sensor = true;
    rest = rest ? recentre(rest, now, e.timeStamp - read) : now;
    read = e.timeStamp;
    aim(tiltFromAttitude(now, rest, screen.orientation?.angle));
  };

  const android = Capacitor.getPlatform() === "android";
  host.addEventListener("pointermove", onMove);
  host.addEventListener("pointerleave", onLeave);
  host.addEventListener("pointercancel", onLeave);
  if (android) window.addEventListener("deviceorientation", onAttitude);

  return () => {
    cancelAnimationFrame(frame);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    host.removeEventListener("pointercancel", onLeave);
    window.removeEventListener("deviceorientation", onAttitude);
    el.style.removeProperty("transform");
    el.style.removeProperty("--tilt-x");
    el.style.removeProperty("--tilt-y");
  };
}
