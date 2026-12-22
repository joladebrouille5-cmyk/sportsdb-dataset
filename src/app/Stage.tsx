import { motion, useAnimationControls } from "motion/react";
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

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

const Entered = createContext(true);

/** False while the screen is being built out of sight: its own entrance starts when this turns true. */
export function useScreenEntered(): boolean {
  return useContext(Entered);
}

export interface Layer<S> {
  key: string;
  screen: S;
}

export interface StageProps<S> {
  layer: Layer<S>;
  /** 1 forward, -1 back, 0 another tab. */
  dir: 1 | -1 | 0;
  /** Seconds of the entrance; 0 under reduced motion. */
  duration: number;
  render: (screen: S) => ReactNode;
  /** The screen on view changes: called as the new one starts to enter. */
  onEnter: (layer: Layer<S>) => void;
}

/** Shows `layer`, keeping the one before it underneath until the new one has entered. */
export function Stage<S>({ layer, dir, duration, render, onEnter }: StageProps<S>) {
  const [settled, setSettled] = useState(layer);
  const under = settled.key === layer.key ? null : settled;
  // In this order, and keyed: the screen that becomes the one underneath keeps its state.
  return [under, layer].map(
    (l) =>
      l && (
        <Screen
          key={l.key}
          leaving={l === under}
          first={l.key === settled.key}
          dir={dir}
          duration={duration}
          onEnter={() => onEnter(l)}
          onEntered={() => setSettled(l)}
        >
          {render(l.screen)}
        </Screen>
      ),
  );
}

interface ScreenProps {
  children: ReactNode;
  leaving: boolean;
  /** Already on view when it is mounted: nothing to wait for. */
  first: boolean;
  dir: 1 | -1 | 0;
  duration: number;
  onEnter: () => void;
  onEntered: () => void;
}

function Screen({ children, leaving, first, dir, duration, onEnter, onEntered }: ScreenProps) {
  const ref = useRef<HTMLElement>(null);
  const controls = useAnimationControls();
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"waiting" | "entering" | "there">(first ? "there" : "waiting");
  const latest = useRef({ dir, duration, onEnter, onEntered });
  useLayoutEffect(() => {
    latest.current = { dir, duration, onEnter, onEntered };
  });

  // Set by hand: React 18 does not know the attribute.
  useLayoutEffect(() => {
    ref.current!.inert = leaving;
  }, [leaving]);

  // Once its content is there: the pictures it holds, then one painted frame.
  useEffect(() => {
    if (!mounted || phase !== "waiting") return;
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
      if (!gone) setPhase("entering");
    };
    void ready();
    return () => {
      gone = true;
    };
  }, [mounted, phase]);

  useLayoutEffect(() => {
    if (phase !== "entering") return;
    const { dir, duration, onEnter, onEntered } = latest.current;
    onEnter();
    let gone = false;
    const run = async () => {
      if (duration > 0) {
        controls.set(dir === 0 ? { opacity: 1, clipPath: WIPE_FROM } : { opacity: 0.001, x: 24 * dir });
        await controls.start(
          dir === 0 ? { clipPath: WIPE_TO } : { opacity: 1, x: 0 },
          { duration, ease: "easeOut" },
        );
      }
      if (gone) return;
      // At rest nothing is clipped (focus rings, shadows) and the screen keeps no layer of its own.
      controls.set({ opacity: 1, x: 0, clipPath: "none" });
      setPhase("there");
      onEntered();
    };
    void run();
    return () => {
      gone = true;
    };
  }, [phase, controls]);

  return (
    <motion.main
      ref={ref}
      className="screen"
      data-phase={phase}
      data-leaving={leaving || undefined}
      initial={first ? false : { opacity: 0.001 }}
      animate={controls}
    >
      <Entered.Provider value={phase !== "waiting"}>
        <Suspense fallback={null}>
          {children}
          {/* Mounted with the content, once its code has come. */}
          <Mounted onMounted={() => setMounted(true)} />
        </Suspense>
      </Entered.Provider>
    </motion.main>
  );
}

function Mounted({ onMounted }: { onMounted: () => void }) {
  useEffect(onMounted, []);
  return null;
}
