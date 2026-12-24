import { Capacitor } from "@capacitor/core";
import { gsap } from "gsap";
import { SplitText } from "gsap/SplitText";
import { useEffect, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import type { Crest } from "../../club/crest";
import { firstScreen, withWelcome } from "../../club/firstSteps";
import { initGame, useGame } from "../../core/store";
import { LightRays } from "../../fx/LightRays";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Button } from "../components/Button";
import { crestOutline, CrestView } from "../components/CrestView";
import "./boot.css";

gsap.registerPlugin(SplitText);

/** The game's own crest. */
const GAME_CREST: Crest = {
  shape: "ecu", pattern: "bande", c1: "#0b4f30", c2: "#f7f5f0", c3: "#f7f5f0", mono: "FCO", stars: 0,
};

/** How long the still screen stays with reduced motion, in milliseconds. */
const STILL_MS = 800;

/**
 * The first screen: the floodlights come on, the game's crest is traced, its name lands letter by letter. It gives way
 * to the founding of the club, or to the game, once the animation is over and the game is loaded. A tap skips the
 * animation; with reduced motion everything is simply there.
 */
export function Boot() {
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const saveRead = useGame((s) => s.saveRead);
  const ready = useGame((s) => s.ready);
  const failed = useGame((s) => s.failed);
  const [done, setDone] = useState(false);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  /** Touched before the animation had begun: it is skipped as soon as it is there. */
  const skipped = useRef(false);
  // The colour of the sport, as the tokens give it: the shader wants its value.
  const [tint] = useState(() => getComputedStyle(document.documentElement).getPropertyValue("--sport").trim());

  // The save says whether the player wants things to move: nothing moves before it is read.
  const start = saveRead || failed;

  useEffect(() => {
    if (!start) return;
    // On the phone sound may play before any touch; a browser waits for one (main.tsx).
    if (Capacitor.isNativePlatform()) sound.unlock();
    if (reduce) {
      // Nothing moves, but the crest is there long enough to be seen.
      const timer = setTimeout(() => setDone(true), STILL_MS);
      return () => clearTimeout(timer);
    }
    let gone = false;
    let context: gsap.Context | null = null;
    // Letters are measured once their font is there.
    void document.fonts.load('900 48px "Big Shoulders Display"').finally(() => {
      if (gone) return;
      sound.play("riser", { volume: 0.55 });
      context = gsap.context(() => {
        const name = new SplitText(".boot-word", { type: "chars", aria: "none" });
        timeline.current = gsap
          .timeline({ onComplete: () => setDone(true) })
          .set(".boot-stage", { autoAlpha: 1 })
          .fromTo(".boot-trace path", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.8, ease: "power2.inOut" })
          .fromTo(".boot-crest", { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.5, ease: "power3.out" }, 0.65)
          .to(".boot-trace", { autoAlpha: 0, duration: 0.2 }, 1.05)
          .fromTo(".boot-mark", { scale: 1.12 }, { scale: 1, duration: 0.55, ease: "back.out(2.2)" }, 0.65)
          .from(name.chars, { yPercent: 60, autoAlpha: 0, duration: 0.42, stagger: 0.045, ease: "back.out(1.8)" }, 0.95)
          .from(".boot-rule", { scaleX: 0, duration: 0.45, ease: "power3.inOut" }, 1.45);
        if (skipped.current) timeline.current.progress(1);
      }, root);
    });
    return () => {
      gone = true;
      context?.revert();
      timeline.current = null;
    };
  }, [start, reduce]);

  // Once: the screen being left stays mounted until the next one has entered.
  const left = useRef(false);
  useEffect(() => {
    if (!done || !ready || left.current) return;
    left.current = true;
    // Resumed where the player stands: a club without its first cards is given them now.
    const game = useGame.getState();
    const save = withWelcome(game.save, game.catalog!, Date.now());
    if (save !== game.save) {
      game.update(() => save);
      void game.flush();
    }
    useNav.getState().go({ t: "replace", s: firstScreen(save) });
  }, [done, ready]);

  return (
    <div
      ref={root}
      className="boot"
      data-boot={done ? "done" : start ? "playing" : "waiting"}
      // A tap skips what is left to see.
      onPointerDown={() => {
        if (reduce) return setDone(true);
        skipped.current = true;
        timeline.current?.progress(1);
      }}
    >
      <LightRays intensity={0.9} tint={tint} className="boot-rays" />
      {/* Hidden until the animation sets its first frame. */}
      <div className="boot-stage" data-still={reduce || undefined}>
        <div className="boot-mark">
          <svg className="boot-trace" viewBox="0 0 100 100" aria-hidden="true">
            <path d={crestOutline(GAME_CREST.shape)} pathLength={1} />
          </svg>
          <div className="boot-crest">
            <CrestView crest={GAME_CREST} size={188} />
          </div>
        </div>
        <h1 className="boot-name display" aria-label="FC Omnisport">
          <span className="boot-word boot-word--club" aria-hidden="true">FC</span>
          <span className="boot-word" aria-hidden="true">Omnisport</span>
        </h1>
        <span className="boot-rule" aria-hidden="true" />
      </div>
      {failed && (
        <div className="boot-error" role="alert">
          <p>Les joueurs n’ont pas pu se charger.</p>
          <Button kind="secondary" onPress={() => void initGame().catch((e) => console.warn("Chargement du jeu impossible.", e))}>
            Réessayer
          </Button>
        </div>
      )}
      {done && !ready && !failed && <p className="boot-wait label">Chargement</p>}
    </div>
  );
}
