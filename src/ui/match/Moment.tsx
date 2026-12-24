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
 * long the match waits for it. A goal then stays covered until the picture has cut (`cut`).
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
  /** The picture behind has gone back to the centre circle: it can be uncovered. A penalty missed is followed by no cut. */
  cut?: boolean;
}

export function Moment({ moment, onDone }: { moment: BigMoment; onDone(): void }) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const { canvasRef, burst } = useBurst({ density: 1.25 });
  const limit = useNaturalLimit();
  const { kind, word, label, min, colours, crest, card, note, ms, cut } = moment;
  const timeline = useRef<gsap.core.Timeline>(undefined);

  useLayoutEffect(() => {
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const total = ms / 1000;
    const context = gsap.context(() => {
      const tl = (timeline.current = gsap.timeline({ onComplete: onDone }));
      const all = q(".moment-dim, .moment-slab, .moment-word, .moment-player, .moment-plate");
      if (reduce) {
        tl.fromTo(all, { opacity: 0 }, { opacity: 1, duration: 0.16 }, 0).to(all, { opacity: 0, duration: 0.16 }, total + 0.01);
        if (kind !== "missed") tl.addPause(total);
        return;
      }
      if (kind === "for") {
        // First the word alone, over the whole picture; then it goes up and leaves the picture to the scorer.
        const [w, h] = [el.clientWidth, el.clientHeight];
        const word = q<HTMLElement>(".moment-word")[0]!;
        const [plate] = q<HTMLElement>(".moment-plate");
        const [player] = q<HTMLElement>(".moment-player");
        const top = word.offsetTop;
        const alone = (w - 2 * word.offsetLeft) / word.offsetWidth;
        const bust = h - plate!.offsetHeight - player!.offsetHeight;
        const beside = Math.min(alone, Math.max(0.6, (bust + player!.offsetHeight * 0.24 - top) / word.offsetHeight));
        const band = top + word.offsetHeight * beside + 18;
        const turn = total * 0.31;
        const { chars } = new SplitText(word, { type: "chars", aria: "none" });
        gsap.set(word, { transformOrigin: "0% 0%" });
        tl.fromTo(q(".moment-slab"), { xPercent: -112 }, { xPercent: 0, duration: 0.26, ease: "power4.out" }, 0)
          .set(word, { scale: alone, y: (h - word.offsetHeight * alone) / 2 - top + 16 }, 0)
          .fromTo(chars, { yPercent: 130, rotate: 6 }, { yPercent: 0, rotate: 0, duration: 0.42, stagger: 0.08, ease: "back.out(1.6)" }, 0.08)
          .call(() => {
            const colors = [colours.main, colours.trim, colours.ink];
            burst(w * 0.12, h * 0.3, { count: 70, colors, power: 1.25 });
            burst(w * 0.9, h * 0.24, { count: 70, colors, power: 1.25 });
          }, undefined, 0.24)
          .to(word, { scale: beside, y: 0, duration: 0.44, ease: "expo.inOut" }, turn)
          .to(q(".moment-slab"), { y: band - h, duration: 0.44, ease: "expo.inOut" }, turn)
          .fromTo(q(".moment-player"), { xPercent: 104 }, { xPercent: 0, duration: 0.6, ease: "expo.out" }, turn + 0.2)
          .to(q(".moment-player"), { x: -12, duration: Math.max(0.2, total - turn - 0.8), ease: "none" }, turn + 0.8)
          .fromTo(q(".moment-plate"), { yPercent: 104 }, { yPercent: 0, duration: 0.4, ease: "power4.out" }, turn + 0.14)
          .fromTo(q(".moment-wipe"), { x: 0, xPercent: -130 }, { xPercent: 0, duration: 0.3, ease: "power2.in" }, total - 0.3)
          .set(all, { autoAlpha: 0 }, total)
          .addPause(total + 0.01)
          .to(q(".moment-wipe"), { xPercent: 130, duration: 0.34, ease: "power2.out" }, total + 0.02);
      } else if (kind === "against") {
        // No slide, no bounce: it is there, then the picture is cut.
        tl.fromTo(q(".moment-dim"), { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0)
          .fromTo(q(".moment-slab"), { yPercent: 104 }, { yPercent: 0, duration: 0.2, ease: "power3.out" }, 0.22)
          .fromTo(q(".moment-player"), { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.38)
          .fromTo(q(".moment-plate"), { opacity: 0 }, { opacity: 1, duration: 0.14 }, 0.38)
          .addPause(total)
          .set(all, { autoAlpha: 0 }, total + 0.01)
          .set(q(".moment-cut"), { autoAlpha: 1 }, total + 0.01)
          .set(q(".moment-cut"), { autoAlpha: 0 }, total + 0.1);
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

  // The cut may come a little before the wipe has closed, or after: it is what opens it.
  useLayoutEffect(() => {
    if (cut) timeline.current?.play(Math.max(timeline.current.time(), ms / 1000) + 0.012);
  }, [cut]);

  const style = { "--club": colours.main, "--club-trim": colours.trim, "--club-ink": colours.ink } as CSSProperties;
  return (
    <div ref={root} className="moment" data-kind={kind} style={style} data-bleed="" aria-hidden="true">
      <i className="moment-dim" />
      <i className="moment-slab" />
      {kind === "missed" ? (
        <span className="moment-room" data-bleed="">
          <b className="moment-word display">{word}</b>
        </span>
      ) : (
        kind === "for" && <b className="moment-word display">{word}</b>
      )}
      <span className="moment-player" data-bleed="">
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
