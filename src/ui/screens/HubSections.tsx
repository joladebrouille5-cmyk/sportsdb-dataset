import { useRef, type CSSProperties } from "react";
import { useLayers } from "../../app/Layers";
import type { Sport } from "../../data/types";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { usePressed } from "../components/Button";
import { useNaturalLimit } from "./naturalLimit";

/**
 * A section still closed: its athlete (public/img/sections), framed on the face by `x` (where the head stands, in %
 * of the picture's width) and `zoom` (the picture's height against the slat's), and when it opens (spec 13).
 */
interface Closed { sport: Exclude<Sport, "foot">; name: string; when: string; x: number; zoom: number }

const CLOSED: readonly Closed[] = [
  { sport: "basket", name: "Basket", when: "Le basket ouvre en premier.", x: 50, zoom: 1.3 },
  { sport: "tennis", name: "Tennis", when: "Le tennis ouvre après le basket.", x: 47, zoom: 1.3 },
  { sport: "cyclisme", name: "Cyclisme", when: "Le cyclisme ouvre après le tennis.", x: 52, zoom: 1.24 },
  { sport: "f1", name: "F1", when: "La F1 ouvre après le cyclisme.", x: 50, zoom: 1.12 },
  { sport: "combat", name: "Combat", when: "Le combat ouvre après la F1.", x: 52, zoom: 1.15 },
  { sport: "catch", name: "Catch", when: "Le catch ouvre avec le combat.", x: 50, zoom: 1.15 },
];

const SHAKE: Keyframe[] = [0, -5, 4, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` }));

/** The six other sports, side by side like a team's roster: announced once, each saying when on a touch. */
export function HubSections() {
  return (
    <section className="hub-others" aria-labelledby="hub-others-title">
      <h2 id="hub-others-title" className="hub-soon label hub-in" style={{ "--i": 3 } as CSSProperties}>
        Bientôt au club
      </h2>
      <div className="hub-slats">
        {CLOSED.map((s, i) => (
          <Slat key={s.sport} section={s} order={4 + i} />
        ))}
      </div>
    </section>
  );
}

function Slat({ section: { sport, name, when, x, zoom }, order }: { section: Closed; order: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const pressed = usePressed();
  const limit = useNaturalLimit();
  const touch = () => {
    sound.play("tap");
    haptic("light");
    if (!reduce) ref.current?.animate(SHAKE, { duration: 320, easing: "ease-out" });
    useLayers.getState().showToast(when);
  };
  return (
    <div className="hub-slot hub-in" style={{ "--i": order, "--light": `var(--${sport})` } as CSSProperties}>
      <button ref={ref} type="button" className="hub-slat" data-sport={sport} onClick={touch} {...pressed}>
        <span className="hub-portrait" data-bleed="" aria-hidden="true" style={limit.style}>
          <img
            src={`img/sections/${sport}.webp`}
            alt=""
            onLoad={limit.onLoad}
            draggable={false}
            style={{ "--head": x / 100, "--zoom": zoom } as CSSProperties}
          />
        </span>
        <span className="hub-sport display">{name}</span>
      </button>
    </div>
  );
}
