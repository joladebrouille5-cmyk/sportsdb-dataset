import { App as CapApp } from "@capacitor/app";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect } from "react";
import { useReducedMotion } from "../fx/motion";
import { Layers } from "./Layers";
import { backAction, useNav, type Screen } from "./nav";
import { SCREENS, SCREEN_TITLES } from "./screens";
import "./app.css";

/** Shown for a screen whose component is not registered yet: title bar and a back button. */
function Fallback({ screen }: { screen: Screen }) {
  const go = useNav((s) => s.go);
  return (
    <div className="fallback">
      <header className="titlebar">
        <button type="button" className="titlebar-back" aria-label="Retour" onClick={() => go({ t: "pop" })}>
          ‹
        </button>
        <h1>{SCREEN_TITLES[screen.id]}</h1>
      </header>
    </div>
  );
}

function ScreenView({ screen }: { screen: Screen }) {
  const Component = SCREENS[screen.id];
  return Component ? <Component {...screen} /> : <Fallback screen={screen} />;
}

export function App() {
  const stack = useNav((s) => s.stack);
  const dir = useNav((s) => s.dir);
  const go = useNav((s) => s.go);
  const reduce = useReducedMotion();
  const top = stack[stack.length - 1]!;

  // Android back button: pop, or minimise at the root; never leaves a running match.
  useEffect(() => {
    const handle = CapApp.addListener("backButton", () => {
      const action = backAction(useNav.getState().stack);
      if (action === "pop") go({ t: "pop" });
      else if (action === "minimise") void CapApp.minimizeApp();
    });
    return () => void handle.then((h) => h.remove());
  }, [go]);

  const d = reduce ? 0 : 0.28;
  const variants = {
    enter: (k: number) =>
      k === 0
        ? { opacity: 1, clipPath: "polygon(0% 0%, 0% 0%, -30% 100%, -30% 100%)" }
        : { opacity: 0, x: reduce ? 0 : 24 * k },
    center: { opacity: 1, x: 0, clipPath: "polygon(0% 0%, 130% 0%, 100% 100%, -30% 100%)" },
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
            <ScreenView screen={top} />
          </motion.main>
        </AnimatePresence>
        <Layers />
      </div>
    </MotionConfig>
  );
}
