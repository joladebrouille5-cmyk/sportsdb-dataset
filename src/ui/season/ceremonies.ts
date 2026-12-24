/**
 * The four ends of a season, each with its own rhythm, over the same pieces of the screen. A ceremony plays on the head
 * of the screen while it covers it all, then the head goes up to its place and leaves the table and the rewards below.
 */
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import { haptic } from "../../fx/haptics";
import { sound, type Sfx } from "../../fx/sound";
import type { Verdict } from "./seasonView";

gsap.registerPlugin(SplitText);

export interface Stage {
  root: HTMLElement;
  /** Flakes from a point of the screen, given as shares of its width and height. */
  burst(x: number, y: number, count: number, power: number): void;
  /** The head has reached its place: the rest may come. */
  done(): void;
}

/** How large the crest and the word grow while they hold the screen alone. */
const CREST_ALONE = 1.8;
const WORD_ALONE = 1.9;

export function ceremony(kind: Verdict, { root, burst, done }: Stage): gsap.core.Timeline {
  const q = gsap.utils.selector(root);
  const [head] = q<HTMLElement>(".end-head");
  const [crest] = q<HTMLElement>(".end-crest");
  const [word] = q<HTMLElement>(".end-word");
  const [under] = q<HTMLElement>(".end-under");
  const full = root.clientHeight;
  const low = head!.offsetHeight;
  // Read before anything is transformed. The two grow, the small print keeps its size: each moves to make room.
  // Between the banners of a title, the word has less room.
  const room = kind === "title" ? root.clientWidth * 0.68 : root.clientWidth - 40;
  const big = Math.min(WORD_ALONE, room / word!.offsetWidth);
  const crestMore = crest!.offsetHeight * (CREST_ALONE - 1);
  const wordMore = word!.offsetHeight * (big - 1);
  const alone = [
    { el: crest!, scale: CREST_ALONE, y: -wordMore / 2 },
    { el: word!, scale: big, y: crestMore / 2 },
    { el: under!, scale: 1, y: (crestMore + wordMore) / 2 },
    // The line of a season that changes nothing stays under the word.
    ...q<HTMLElement>(".end-rule").map((el) => ({ el, scale: 1, y: (crestMore + wordMore) / 2 })),
  ];
  const tl = gsap.timeline({ paused: true });
  const say = (name: Sfx, at: number, volume = 1, rate = 1) => tl.call(() => sound.play(name, { volume, rate }), undefined, at);
  const feel = (h: Parameters<typeof haptic>[0], at: number) => tl.call(() => haptic(h), undefined, at);
  const flakes = (at: number, x: number, y: number, count: number, power: number) => tl.call(() => burst(x, y, count, power), undefined, at);
  /** The head goes up, the words come back to their size, the rest of the screen follows. */
  const settle = (at: number, seconds = 0.6) => {
    tl.addLabel("settle", at).to(head!, { height: low, duration: seconds, ease: "expo.inOut" }, at);
    for (const { el } of alone) tl.to(el, { scale: 1, y: 0, duration: seconds, ease: "expo.inOut" }, at);
    tl.call(done, undefined, at + seconds * 0.6).set(head!, { clearProps: "height" }, at + seconds);
  };
  const { chars } = new SplitText(word!, { type: "chars", aria: "none" });
  tl.set(head!, { height: full }, 0);
  for (const { el, scale, y } of alone) tl.set(el, { scale, y }, 0);
  const [crestY, underY] = [alone[0]!.y, alone[2]!.y];
  if (kind === "up") {
    // Higher than the middle: the number comes under.
    tl.set(q(".end-group"), { y: -full * 0.17 }, 0)
      .fromTo(q(".end-half"), { xPercent: (i: number) => (i ? 104 : -104) }, { xPercent: 0, duration: 0.42, ease: "power4.out" }, 0)
      .fromTo(crest!, { scale: CREST_ALONE * 3, opacity: 0 }, { scale: CREST_ALONE, opacity: 1, duration: 0.42, ease: "power3.in" }, 0.2)
      .fromTo(q(".end-group"), { x: 0 }, { x: 7, duration: 0.05, yoyo: true, repeat: 3 }, 0.62)
      .fromTo(chars, { yPercent: 130, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.42, stagger: 0.06, ease: "back.out(2)" }, 0.72)
      .fromTo(q(".end-under"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, 3.55)
      // The old number, then the new one stamped over it.
      .fromTo(q(".end-stamp"), { opacity: 0 }, { opacity: 1, duration: 0.25 }, 1.25)
      .fromTo(q(".end-stamp-old"), { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.3, ease: "power3.out" }, 1.25)
      .to(q(".end-stamp-old"), { yPercent: 80, opacity: 0, duration: 0.22, ease: "power2.in" }, 1.82)
      .fromTo(q(".end-stamp-new"), { scale: 3.4, opacity: 0, rotate: -9 }, { scale: 1, opacity: 1, rotate: 0, duration: 0.3, ease: "power4.in" }, 1.92)
      .fromTo(q(".end-stamp"), { y: 0 }, { y: 12, duration: 0.05, yoyo: true, repeat: 1 }, 2.22)
      .to(q(".end-stamp"), { scale: 0.6, opacity: 0, duration: 0.3, ease: "power2.in" }, 3.25);
    say("reveal_impact", 0.6);
    say("goal_roar", 0.7, 0.9);
    say("levelup", 2.2);
    say("reveal_impact", 2.22, 0.8, 0.85);
    feel("heavy", 0.62);
    feel("success", 0.9);
    feel("heavy", 2.22);
    flakes(0.64, 0.08, 0.32, 70, 1.2);
    flakes(0.82, 0.92, 0.28, 70, 1.2);
    flakes(2.24, 0.5, 0.66, 110, 1.1);
    flakes(2.9, 0.2, 0.18, 40, 0.8);
    flakes(3.2, 0.8, 0.15, 40, 0.8);
    settle(3.4);
    tl.to(q(".end-group"), { y: 0, duration: 0.6, ease: "expo.inOut" }, "settle");
  } else if (kind === "title") {
    tl.fromTo(q(".end-banner"), { yPercent: -102 }, { yPercent: 0, duration: 0.9, stagger: 0.18, ease: "bounce.out" }, 0.2)
      .fromTo(crest!, { y: crestY + 130, opacity: 0, scale: 0.6 }, { y: crestY, opacity: 1, scale: CREST_ALONE, duration: 1.1, ease: "expo.out" }, 0.9)
      .fromTo(chars, { yPercent: -150, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.3, stagger: 0.13, ease: "power3.in" }, 1.7)
      .fromTo(q(".end-under"), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 3.2);
    say("riser", 0.1, 0.8);
    say("reveal_impact", 2.95);
    say("goal_roar", 3);
    say("levelup", 3.05);
    for (let i = 0; i < chars.length; i++) feel("light", 2 + i * 0.13);
    feel("heavy", 2.95);
    flakes(2.95, 0.1, 0.45, 90, 1.3);
    flakes(2.95, 0.9, 0.45, 90, 1.3);
    // Then it rains, for as long as the screen is the club's alone.
    for (let i = 0; i < 14; i++) flakes(3.15 + i * 0.22, 0.1 + ((i * 0.37) % 0.8), -0.02, 26, 0.45);
    settle(5.2, 0.8);
  } else if (kind === "stay") {
    tl.fromTo(crest!, { y: crestY + 24, opacity: 0 }, { y: crestY, opacity: 1, duration: 0.8, ease: "power2.out" }, 0.1)
      .fromTo(word!, { clipPath: "inset(-10% 100% -10% 0)" }, { clipPath: "inset(-10% 0% -10% 0)", duration: 0.7, ease: "power2.inOut" }, 0.5)
      .fromTo(q(".end-rule"), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "power2.inOut" }, 0.7)
      .fromTo(q(".end-under"), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 1.1);
    say("whistle_end", 0.15, 0.7);
    feel("light", 0.5);
    settle(1.9, 0.8);
  } else {
    // Everything goes down, slowly: the lights, the crest, the number.
    tl.fromTo(q(".end-ground img"), { filter: "saturate(1) brightness(0.8)" }, { filter: "saturate(0.05) brightness(0.3)", duration: 2.2, ease: "power1.inOut" }, 0)
      .fromTo(crest!, { y: crestY - 46, opacity: 0 }, { y: crestY, opacity: 1, duration: 1.4, ease: "power2.inOut" }, 0.2)
      .fromTo(chars, { opacity: 0 }, { opacity: 1, duration: 0.5, stagger: 0.05 }, 0.8)
      .fromTo(under!, { opacity: 0, y: underY - 14 }, { opacity: 1, y: underY, duration: 0.7, ease: "power2.out" }, 1.7);
    say("whistle_end", 0.1, 0.6, 0.9);
    say("swap", 1.75, 0.6, 0.7);
    feel("medium", 0.8);
    settle(2.9, 0.8);
  }
  return tl;
}
