import { motion, useAnimationControls } from "motion/react";
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  entered,
  entering,
  initStage,
  left,
  navigate,
  type Dir,
  type Layer,
  type Shown,
  type StageState,
} from "./stageState";

/*
 * The screens and the way from one to the next. The screen being left stays in full view while the next one is
 * built out of sight: mounted, its pictures decoded, painted. Only then does it enter, over the other one, which
 * leaves once covered. So there is never an empty frame, nor a screen whose pictures turn up after it.
 */

/** How long the pictures of a screen are waited for: a slow or missing one never blocks. */
const PICTURES_MS = 250;
/** A tab change wipes the new screen in along the bias. */
const WIPE_FROM = "polygon(0% 0%, 0% 0%, -30% 100%, -30% 100%)";
const WIPE_TO = "polygon(0% 0%, 130% 0%, 100% 100%, -30% 100%)";

/** Where a screen stands: the phases of the one asked for, and the two ways of being another. */
type Role = StageState<unknown>["phase"] | "under" | "leaving";

const Role = createContext<Role>("there");

/** False while the screen is being built out of sight: its own entrance starts when this turns true. */
export function useScreenEntered(): boolean {
  return useContext(Role) !== "waiting";
}

/** True once another screen has been asked for over or in place of this one. */
export function useScreenLeft(): boolean {
  const role = useContext(Role);
  return role === "under" || role === "leaving";
}

/** Follows the navigation: `state` says which screens are in the page (stageState.ts). */
export function useStage<S>(layer: Layer<S>, dir: Dir) {
  const [state, setState] = useState(() => initStage(layer));
  const next = navigate(state, layer, dir);
  // Adjusted while rendering, so that no frame is painted with the screens of before.
  if (next !== state) setState(next);
  return [next, setState] as const;
}

export interface StageProps<S> {
  stage: ReturnType<typeof useStage<S>>;
  /** Seconds of the entrance; 0 under reduced motion. */
  duration: number;
  render: (screen: S) => ReactNode;
}

export function Stage<S>({ stage: [state, setState], duration, render }: StageProps<S>) {
  const { under, top, phase, leaving } = state;
  const screen = (l: Shown<S>, role: Role) => (
    // Keyed by its number: a screen keeps its state as it changes role.
    <Screen
      key={l.n}
      role={role}
      dir={l.dir}
      duration={duration}
      onEntering={() => setState((s) => entering(s, l.n))}
      onEntered={() => setState((s) => entered(s, l.n))}
      onLeft={() => setState((s) => left(s, l.n))}
    >
      {render(l.screen)}
    </Screen>
  );
  // From the bottom up.
  return [under && screen(under, "under"), screen(top, phase), leaving && screen(leaving, "leaving")];
}

interface ScreenProps {
  children: ReactNode;
  role: Role;
  dir: Dir;
  duration: number;
  onEntering: () => void;
  onEntered: () => void;
  onLeft: () => void;
}

function Screen({ children, role, dir, duration, onEntering, onEntered, onLeft }: ScreenProps) {
  const ref = useRef<HTMLElement>(null);
  const controls = useAnimationControls();
  const [mounted, setMounted] = useState(false);
  /** On view when it was mounted: nothing to set before the first paint. */
  const [first] = useState(role === "there");
  const latest = useRef({ duration, onEntering, onEntered, onLeft });
  useLayoutEffect(() => {
    latest.current = { duration, onEntering, onEntered, onLeft };
  });

  // Set by hand: React 18 does not know the attribute.
  const off = role === "under" || role === "leaving";
  useLayoutEffect(() => {
    ref.current!.inert = off;
  }, [off]);

  // Once its content is there: the pictures it holds, then one painted frame.
  useEffect(() => {
    if (!mounted || role !== "waiting") return;
    let gone = false;
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    const ready = async () => {
      // A screen may draw more after measuring itself.
      await frame();
      const pictures = [...(ref.current?.querySelectorAll("img") ?? [])].filter((img) => img.loading !== "lazy");
      await Promise.race([
        Promise.all(pictures.map((img) => img.decode().catch(() => {}))),
        new Promise((done) => setTimeout(done, PICTURES_MS)),
      ]);
      await frame();
      await frame();
      if (!gone) latest.current.onEntering();
    };
    void ready();
    return () => {
      gone = true;
    };
  }, [mounted, role]);

  useLayoutEffect(() => {
    if (role === "waiting") return;
    // In place, or covered while it was still coming: whole, unclipped (focus rings, shadows), no layer of its own.
    if (role === "there" || role === "under") {
      controls.stop();
      controls.set({ opacity: 1, x: 0, clipPath: "none" });
      return;
    }
    const { duration, onEntered, onLeft } = latest.current;
    const done = role === "entering" ? onEntered : onLeft;
    let gone = false;
    const run = async () => {
      if (duration > 0) {
        const away = dir === 0 ? { clipPath: WIPE_FROM } : { opacity: 0, x: 24 * dir };
        if (role === "entering") {
          controls.set(dir === 0 ? { opacity: 1, clipPath: WIPE_FROM } : { opacity: 0.001, x: 24 * dir });
        }
        // Leaving is the entrance played back, from wherever it had got to.
        const to = role === "leaving" ? away : dir === 0 ? { clipPath: WIPE_TO } : { opacity: 1, x: 0 };
        await controls.start(to, { duration, ease: "easeOut" });
      }
      if (!gone) done();
    };
    void run();
    return () => {
      gone = true;
    };
  }, [role, dir, controls]);

  return (
    <motion.main
      ref={ref}
      className="screen"
      data-phase={role}
      initial={first ? false : { opacity: 0.001 }}
      animate={controls}
    >
      <Role.Provider value={role}>
        <Suspense fallback={null}>
          {children}
          {/* Mounted with the content, once its code has come. */}
          <Mounted onMounted={() => setMounted(true)} />
        </Suspense>
      </Role.Provider>
    </motion.main>
  );
}

function Mounted({ onMounted }: { onMounted: () => void }) {
  useEffect(onMounted, []);
  return null;
}
