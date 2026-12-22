import { App as CapApp } from "@capacitor/app";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useReducedMotion } from "../fx/motion";
import { closeTopSheet, hasOpenSheet } from "../ui/components/Sheet";
import { NavBar } from "../ui/components/NavBar";
import { TopBar } from "../ui/components/TopBar";
import { Layers } from "./Layers";
import { backAction, tabOf, useNav, type Screen } from "./nav";
import { SCREENS, SCREEN_TITLES } from "./screens";
import { Stage } from "./Stage";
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

export function App() {
  const stack = useNav((s) => s.stack);
  const dir = useNav((s) => s.dir);
  const go = useNav((s) => s.go);
  const reduce = useReducedMotion();
  const top = stack[stack.length - 1]!;
  const layer = { key: `${stack.length}:${top.id}`, screen: top };
  // The screen on view, which is the one being left until the next is ready to enter: the bar follows it, except
  // from tab to tab, where its marker answers the finger at once.
  const [seen, setSeen] = useState(layer);
  const tab = tabOf(top) && tabOf(seen.screen) ? tabOf(top) : tabOf(seen.screen);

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

  return (
    // The in-game setting (or the phone's) turns off every transform and layout animation of motion/react.
    <MotionConfig reducedMotion={reduce ? "always" : "never"}>
      <div className="shell">
        <Stage
          layer={layer}
          dir={dir}
          duration={d}
          render={(screen) => <ScreenView screen={screen} />}
          onEnter={setSeen}
        />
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
