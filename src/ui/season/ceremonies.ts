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
  // Between the banners of a title, the word has less room; of a promotion too, short of the stripe on the right.
  const room = kind === "title" ? root.clientWidth * 0.68 : kind === "up" ? root.clientWidth * 0.74 : root.clientWidth - 40;
  // A short screen has a promotion or a title to fit between the season told and what stands below: both grow less.
  const tight = (kind === "up" || kind === "title") && full < 760;
  const crestAlone = tight ? 1.3 : CREST_ALONE;
  const big = Math.min(tight ? 1.45 : WORD_ALONE, room / word!.offsetWidth);
  const crestMore = crest!.offsetHeight * (crestAlone - 1);
  const wordMore = word!.offsetHeight * (big - 1);
  const alone = [
    { el: crest!, scale: crestAlone, y: -wordMore / 2 },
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
    tl.to(q(".end-extra"), { opacity: 0, duration: 0.2 }, at);
    tl.addLabel("settle", at).to(head!, { height: low, duration: seconds, ease: "expo.inOut" }, at);
    for (const { el } of alone) tl.to(el, { scale: 1, y: 0, duration: seconds, ease: "expo.inOut" }, at);
    tl.call(done, undefined, at + seconds * 0.6).set(head!, { clearProps: "height" }, at + seconds);
  };
  const { chars } = new SplitText(word!, { type: "chars", aria: "none" });
  const marks = q(".end-record li");
  const [marker] = q<HTMLElement>(".end-marker");
  /** The season is told match by match. */
  const tell = (at: number, beat: number) => {
    tl.fromTo(marks, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.3, stagger: beat, ease: "power2.out" }, at)
      .fromTo(q(".end-record p"), { opacity: 0 }, { opacity: 1, duration: 0.4 }, at + beat * 10);
  };
  /**
   * The staircase rises, then the crest goes to its step: `move` tells how. A crest that changes division starts on the
   * step it leaves.
   */
  const climb = (at: number, go: number, move: (to: gsap.core.Timeline, x: number, y: number) => void) => {
    tl.fromTo(q(".end-stairs li"), { scaleY: 0, transformOrigin: "bottom" }, { scaleY: 1, duration: 0.4, stagger: 0.04, ease: "power3.out" }, at);
    const from = q<HTMLElement>(".end-stairs li[data-from]")[0]!;
    const to = marker!.parentElement!;
    const hop = gsap.timeline();
    move(hop, from.offsetLeft - to.offsetLeft, to.offsetHeight - from.offsetHeight);
    tl.add(hop, go);
  };
  const [crestY, underY] = [alone[0]!.y, alone[2]!.y];
  /** How tall the group stands while it holds the screen. */
  const scaled = under!.offsetTop + under!.offsetHeight - crest!.offsetTop + crestMore + wordMore;
  const record = q<HTMLElement>(".end-record")[0]!;
  const told = record.offsetTop + record.offsetHeight;
  tl.set(head!, { height: full }, 0);
  for (const { el, scale, y } of alone) tl.set(el, { scale, y }, 0);
  if (kind === "title") {
    // In the middle of what the season told and the cup leave.
    const cup = q<HTMLElement>(".end-cup")[0]!;
    // The cup hangs from the bottom: where it stands once the head holds the whole screen.
    const cupTop = full - (low - cup.offsetTop);
    tl.set(q(".end-group"), { y: (told + cupTop - full) / 2 }, 0).to(q(".end-group"), { y: 0, duration: 0.8, ease: "expo.inOut" }, 7);
  }
  if (kind === "up") {
    // Higher than the middle, to leave the number its place under, but clear of the season told above.
    const lift = Math.min(0, told + 8 - (full - scaled) / 2);
    tl.set(q(".end-group"), { y: lift }, 0)
      .fromTo(q(".end-half"), { xPercent: (i: number) => (i ? 104 : -104) }, { xPercent: 0, duration: 0.42, ease: "power4.out" }, 0)
      .fromTo(crest!, { scale: crestAlone * 3, opacity: 0 }, { scale: crestAlone, opacity: 1, duration: 0.42, ease: "power3.in" }, 0.2)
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
    tell(0.9, 0.09);
    climb(0.9, 2.35, (hop, x, y) => {
      hop.fromTo(marker!, { x }, { x: 0, duration: 0.6, ease: "power1.inOut" }, 0)
        .fromTo(marker!, { y }, { y: -22, duration: 0.36, ease: "power2.out" }, 0)
        .to(marker!, { y: 0, duration: 0.24, ease: "power2.in" }, 0.36);
    });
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
      .fromTo(crest!, { y: crestY + 130, opacity: 0, scale: 0.6 }, { y: crestY, opacity: 1, scale: crestAlone, duration: 1.1, ease: "expo.out" }, 0.9)
      .fromTo(chars, { yPercent: -150, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.3, stagger: 0.13, ease: "power3.in" }, 1.7)
      .fromTo(q(".end-under"), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 3.2);
    // The season that won it, told one match at a time, then the cup comes up to be held.
    tell(3.3, 0.12);
    for (let i = 0; i < marks.length; i++) feel("selection", 3.3 + i * 0.12);
    tl.fromTo(q(".end-cup"), { yPercent: 115, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.9, ease: "power3.out" }, 4.6)
      .fromTo(q(".end-cup svg"), { scaleY: 1 }, { scaleY: 0.95, transformOrigin: "bottom", duration: 0.09, yoyo: true, repeat: 1 }, 5.45);
    say("sparkle", 4.9);
    say("reveal_impact", 5.45, 0.7, 0.8);
    say("goal_roar", 5.5, 0.6);
    feel("heavy", 5.45);
    flakes(5.5, 0.5, 0.74, 70, 0.9);
    say("riser", 0.1, 0.8);
    say("reveal_impact", 2.95);
    say("goal_roar", 3);
    say("levelup", 3.05);
    for (let i = 0; i < chars.length; i++) feel("light", 2 + i * 0.13);
    feel("heavy", 2.95);
    flakes(2.95, 0.1, 0.45, 90, 1.3);
    flakes(2.95, 0.9, 0.45, 90, 1.3);
    // Then it rains, for as long as the screen is the club's alone.
    for (let i = 0; i < 20; i++) flakes(3.15 + i * 0.22, 0.1 + ((i * 0.37) % 0.8), -0.02, 26, 0.45);
    settle(7, 0.8);
  } else if (kind === "stay") {
    tl.fromTo(crest!, { y: crestY + 24, opacity: 0 }, { y: crestY, opacity: 1, duration: 0.8, ease: "power2.out" }, 0.1)
      .fromTo(word!, { clipPath: "inset(-10% 100% -10% 0)" }, { clipPath: "inset(-10% 0% -10% 0)", duration: 0.7, ease: "power2.inOut" }, 0.5)
      .fromTo(q(".end-rule"), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "power2.inOut" }, 0.7)
      .fromTo(q(".end-under"), { opacity: 0 }, { opacity: 1, duration: 0.5 }, 1.1);
    // The crest leaves its step, and comes back down on it.
    tell(0.7, 0.11);
    climb(0.7, 1.9, (hop) => {
      hop.to(marker!, { y: -18, duration: 0.35, ease: "power2.out" })
        .to(marker!, { y: 0, duration: 0.3, ease: "bounce.out" });
    });
    say("whistle_end", 0.15, 0.7);
    say("swap", 2.35, 0.7);
    feel("light", 0.5);
    feel("medium", 2.4);
    settle(3.2, 0.8);
  } else {
    // Everything goes down, slowly: the lights, the crest, the number.
    tl.fromTo(q(".end-ground img"), { filter: "saturate(1) brightness(0.8)" }, { filter: "saturate(0.05) brightness(0.3)", duration: 2.2, ease: "power1.inOut" }, 0)
      .fromTo(crest!, { y: crestY - 46, opacity: 0 }, { y: crestY, opacity: 1, duration: 1.4, ease: "power2.inOut" }, 0.2)
      .fromTo(chars, { opacity: 0 }, { opacity: 1, duration: 0.5, stagger: 0.05 }, 0.8)
      .fromTo(under!, { opacity: 0, y: underY - 14 }, { opacity: 1, y: underY, duration: 0.7, ease: "power2.out" }, 1.7);
    // It hangs on the edge of its step, then drops to the one below.
    tell(1, 0.13);
    climb(1, 2.4, (hop, x, y) => {
      hop.fromTo(marker!, { x, y }, { x: x * 0.7, y: y - 8, duration: 0.55, ease: "power1.inOut" })
        .to(marker!, { x: 0, duration: 0.5, ease: "none" })
        .to(marker!, { y: 0, duration: 0.5, ease: "bounce.out" }, "<");
    });
    say("whistle_end", 0.1, 0.6, 0.9);
    say("reveal_impact", 3.2, 0.4, 0.6);
    feel("heavy", 3.2);
    say("swap", 1.75, 0.6, 0.7);
    feel("medium", 0.8);
    settle(4.2, 0.8);
  }
  return tl;
}
