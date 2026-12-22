import { App as CapApp } from "@capacitor/app";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Suspense, useEffect } from "react";
import { useReducedMotion } from "../fx/motion";
import { closeTopSheet, hasOpenSheet } from "../ui/components/Sheet";
import { NavBar } from "../ui/components/NavBar";
import { TopBar } from "../ui/components/TopBar";
import { Layers } from "./Layers";
import { backAction, tabOf, useNav, type Screen } from "./nav";
import { SCREENS, SCREEN_TITLES } from "./screens";
import "./app.css";

/** Shown for a screen whose component is not registered yet: its title and a back button. */
function Fallback({ screen }: { screen: Screen }) {
  const go = useNav((s) => s.go);
  // A tab is left through the bar under it.
  return <TopBar title={SCREEN_TITLES[screen.id]} onBack={tabOf(screen) ? undefined : () => go({ t: "pop" })} />;
}

function ScreenView({ screen }: { screen: Screen }) {
  const Component = SCREENS[screen.id];
  return Component ? <Component {...screen} /> : <Fallback screen={screen} />;
}

/** A tab change wipes the new screen in along the bias. */
const WIPE_FROM = "polygon(0% 0%, 0% 0%, -30% 100%, -30% 100%)";
const WIPE_TO = "polygon(0% 0%, 130% 0%, 100% 100%, -30% 100%)";

export function App() {
  const stack = useNav((s) => s.stack);
  const dir = useNav((s) => s.dir);
  const go = useNav((s) => s.go);
  const reduce = useReducedMotion();
  const top = stack[stack.length - 1]!;
  const tab = tabOf(top);

  // CSS animations and transitions read the same setting from <html> (src/ui/styles/base.css).
  useEffect(() => {
    document.documentElement.toggleAttribute("data-reduce-motion", reduce);
  }, [reduce]);

  // Android back button: never leaves a match, closes the open sheet first, pops, or minimises at the root.
  useEffect(() => {
    const handle = CapApp.addListener("backButton", () => {
      const action = backAction(useNav.getState().stack, hasOpenSheet());
      if (action === "close-sheet") closeTopSheet();
      else if (action === "pop") go({ t: "pop" });
      else if (action === "minimise") void CapApp.minimizeApp();
    });
    return () => void handle.then((h) => h.remove());
  }, [go]);

  const d = reduce ? 0 : 0.28;
  const variants = {
    enter: (k: number) => (k === 0 ? { opacity: 1, clipPath: WIPE_FROM } : { opacity: 0, x: reduce ? 0 : 24 * k }),
    // The wipe ends on no clip at all: at rest nothing is clipped (focus rings, shadows) and the screen keeps no
    // layer of its own.
    center: (k: number) =>
      k === 0 ? { opacity: 1, x: 0, clipPath: WIPE_TO, transitionEnd: { clipPath: "none" } } : { opacity: 1, x: 0 },
    exit: (k: number) => ({ opacity: 0, x: k === 0 || reduce ? 0 : -24 * k }),
  };

  return (
    // The in-game setting (or the phone's) turns off every transform and layout animation of motion/react.
    <MotionConfig reducedMotion={reduce ? "always" : "never"}>
      <div className="shell">
        <AnimatePresence initial={false} custom={dir}>
          <motion.main
            key={`${stack.length}:${top.id}`}
            className="screen"
            custom={dir}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: d, ease: "easeOut" }}
          >
            <Suspense fallback={null}>
              <ScreenView screen={top} />
            </Suspense>
          </motion.main>
        </AnimatePresence>
        {/* One bar for all the tabs, so that its marker slides; it sinks out of the way of a pushed screen. */}
        <AnimatePresence initial={false}>
          {tab && (
            <motion.div
              className="shell-nav"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: d, ease: "easeOut" }}
            >
              <NavBar current={tab} />
            </motion.div>
          )}
        </AnimatePresence>
        <Layers />
      </div>
    </MotionConfig>
  );
}
