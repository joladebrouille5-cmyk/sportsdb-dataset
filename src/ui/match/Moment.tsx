import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { useLayoutEffect, useRef, type CSSProperties } from "react";
import type { Crest } from "../../club/crest";
import type { Card } from "../../data/catalog";
import { useReducedMotion } from "../../fx/motion";
import { useBurst } from "../../fx/Particles";
import { CrestView } from "../components/CrestView";
import { useNaturalLimit } from "../screens/naturalLimit";
import type { SideColours } from "./colours";
import { minuteLabel } from "./minutes";
import "./moment.css";

gsap.registerPlugin(SplitText);

/**
 * A moment that takes the whole picture: a goal of the player's club, a goal against it, a penalty missed. `ms` is how
 * long the match waits for it: at its end the picture has cut, under the wipe.
 */
export interface BigMoment {
  key: string;
  kind: "for" | "against" | "missed";
  /** The word across the screen: « BUT », « POTEAU »… A goal against says none. */
  word: string;
  label: string;
  min: number;
  /** Whose colours. */
  colours: SideColours;
  crest: Crest;
  /** Who did it; none for an own goal, told by the crest. */
  card: Card | null;
  /** The second line: the player who gave the ball. */
  note: string | null;
  ms: number;
}

export function Moment({ moment, onDone }: { moment: BigMoment; onDone(): void }) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const { canvasRef, burst } = useBurst({ density: 1.25 });
  const limit = useNaturalLimit();
  const { kind, word, label, min, colours, crest, card, note, ms } = moment;

  useLayoutEffect(() => {
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const total = ms / 1000;
    const context = gsap.context(() => {
      const tl = gsap.timeline({ onComplete: onDone });
      const all = q(".moment-slab, .moment-word, .moment-player, .moment-plate");
      if (reduce) {
        tl.fromTo(all, { opacity: 0 }, { opacity: 1, duration: 0.16 }, 0).to(all, { opacity: 0, duration: 0.16 }, total - 0.16);
        return;
      }
      if (kind === "for") {
        const { chars } = new SplitText(q(".moment-word"), { type: "chars", aria: "none" });
        tl.fromTo(q(".moment-slab"), { xPercent: -112 }, { xPercent: 0, duration: 0.3, ease: "power4.out" }, 0)
          .fromTo(chars, { yPercent: 118, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 0.46, stagger: 0.075, ease: "back.out(1.7)" }, 0.07)
          .fromTo(q(".moment-player"), { xPercent: 86 }, { xPercent: 0, duration: 0.6, ease: "expo.out" }, 0.24)
          .to(q(".moment-player"), { x: -14, duration: total - 0.8, ease: "none" }, 0.8)
          .fromTo(q(".moment-plate"), { xPercent: -106 }, { xPercent: 0, duration: 0.42, ease: "power4.out" }, 0.46)
          .to(q(".moment-word"), { scale: 1.05, duration: total, ease: "none", transformOrigin: "0% 100%" }, 0)
          .call(() => {
            const { clientWidth: w, clientHeight: h } = el;
            const colors = [colours.main, colours.trim, colours.ink];
            burst(w * 0.12, h * 0.36, { count: 70, colors, power: 1.25 });
            burst(w * 0.9, h * 0.3, { count: 70, colors, power: 1.25 });
          }, undefined, 0.3)
          .fromTo(q(".moment-wipe"), { xPercent: -130 }, { xPercent: 0, duration: 0.3, ease: "power2.in" }, total - 0.3)
          .set(all, { autoAlpha: 0 }, total)
          .to(q(".moment-wipe"), { xPercent: 130, duration: 0.34, ease: "power2.out" }, total + 0.02);
      } else if (kind === "against") {
        // No slide, no bounce: it is there, then the picture is cut.
        tl.fromTo(q(".moment-dim"), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0)
          .fromTo(q(".moment-slab"), { xPercent: 104 }, { xPercent: 0, duration: 0.2, ease: "power3.out" }, 0.22)
          .fromTo(q(".moment-player"), { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.4)
          .fromTo(q(".moment-plate"), { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.4)
          .set(all, { autoAlpha: 0 }, total - 0.09)
          .set(q(".moment-cut"), { autoAlpha: 1 }, total - 0.09)
          .set(q(".moment-cut"), { autoAlpha: 0 }, total + 0.06);
      } else {
        const { chars } = new SplitText(q(".moment-word"), { type: "chars", aria: "none" });
        tl.fromTo(q(".moment-slab"), { xPercent: -112 }, { xPercent: 0, duration: 0.24, ease: "power4.out" }, 0)
          .fromTo(chars, { yPercent: 116 }, { yPercent: 0, duration: 0.26, stagger: 0.028, ease: "power3.out" }, 0.06)
          .fromTo(q(".moment-player"), { xPercent: 90 }, { xPercent: 0, duration: 0.42, ease: "expo.out" }, 0.1)
          // The word falls, like the chance.
          .to(chars, { yPercent: 130, rotate: (i: number) => (i % 2 ? 9 : -7), duration: 0.32, stagger: 0.02, ease: "power2.in" }, total - 0.5)
          .to(q(".moment-player"), { xPercent: 100, duration: 0.26, ease: "power2.in" }, total - 0.32)
          .to(q(".moment-slab"), { xPercent: 112, duration: 0.26, ease: "power2.in" }, total - 0.26);
      }
    }, el);
    return () => context.revert();
  }, []);

  const style = { "--club": colours.main, "--club-trim": colours.trim, "--club-ink": colours.ink } as CSSProperties;
  return (
    <div ref={root} className="moment" data-kind={kind} style={style} data-bleed="" aria-hidden="true">
      <i className="moment-dim" />
      <i className="moment-slab" />
      {kind !== "against" && (
        <span className="moment-room" data-bleed="">
          <b className="moment-word display">{word}</b>
        </span>
      )}
      <span className="moment-player">
        {card ? <img src={card.imgHi ?? card.img} alt="" draggable={false} {...limit} /> : <CrestView crest={crest} size={150} />}
      </span>
      {kind !== "missed" && (
        <p className="moment-plate">
          <span className="moment-minute display">{minuteLabel(min)}</span>
          <span className="moment-who">
            <b className="display display-line">{card?.short ?? label}</b>
            {(note || card) && <small>{note ?? label}</small>}
          </span>
        </p>
      )}
      <canvas ref={canvasRef} className="moment-flakes" />
      <span className="moment-wipe" data-bleed="">
        <CrestView crest={crest} size={120} />
      </span>
      <i className="moment-cut" />
    </div>
  );
}
