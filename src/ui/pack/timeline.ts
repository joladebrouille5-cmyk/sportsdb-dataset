/**
 * The opening of a pack as one timeline, from the touch to the summary: the pouch shakes, tears and lets go of its
 * cards; an Or or an Élite is announced by its clues, alone in the light, then turns over; the others follow; all of
 * them settle in the summary. When each thing happens is worked out in rhythm.ts, where it stands in layout.ts.
 *
 * Labels, in order: idle, burst, clues, reveal, fan, summary, always all there; and, for a pack that has them, flag,
 * badge, note, hush, turn, star-n and hand-n in between. What a pack does not have is at the time of what follows.
 */
import { gsap } from "gsap";
import type { Catalog } from "../../data/types";
import type { PackId, PendingPack } from "../../economy/packs";
import { planOpening } from "../../economy/opening";
import { haptic, type Haptic } from "../../fx/haptics";
import { sound, type Sfx } from "../../fx/sound";
import { wave } from "./flag";
import { CARD_RATIO, layoutOf, MINI_RATIO, type Spot, type StageSize } from "./layout";
import { rhythmOf, TURN } from "./rhythm";

export interface CardElements { box: HTMLElement; back: HTMLElement; front: HTMLElement; tag: HTMLElement }

export interface OpeningElements {
  /** Everything that a shock shakes. */
  scene: HTMLElement;
  rays: HTMLElement;
  dark: HTMLElement;
  floor: HTMLElement;
  beam: HTMLElement;
  /** The pouch, whole, then its two halves. */
  pack: HTMLElement;
  whole: HTMLElement;
  top: HTMLElement;
  foot: HTMLElement;
  seams: HTMLElement;
  tear: SVGElement;
  flash: HTMLElement;
  /** Null for a pack without Or or Élite. */
  clues: { flag: HTMLElement; badge: HTMLElement; chalk: SVGElement; note: HTMLElement } | null;
  cards: CardElements[];
}

export interface OpeningOptions {
  reduced: boolean;
  stage: StageSize;
  /** Throws flakes from a point of the screen (useBurst). */
  burst?: (x: number, y: number, o: { count: number; colors: string[]; power: number }) => void;
  /** Called with each label as it is reached. */
  onStep?: (label: string) => void;
}

/** Painted ahead of time: what is about to come is there already, so that nothing is drawn at the last moment. */
const UNSEEN = 0.001;
/** What has had its moment, or is far from it, is not there at all: every layer costs time at every frame. */
const AWAY = { display: "none" };
/** How dark the stand is: behind the tear, behind the clues, behind the cards. */
const DARK = { charge: 0.45, plain: 0.62, clues: 0.93, lit: 0.6 };

/** The foil of each pack in pieces, by the names of its colours in tokens.css. */
const FLAKES: Record<PackId, string[]> = {
  gratuit: ["ivory", "ivory", "foot"],
  classique: ["silver-1", "silver-2", "silver-3"],
  sport: ["foot", "turf-2", "ivory"],
  elite: ["leaf-1", "leaf-2", "obsidian-1"],
  bienvenue: ["turf-1", "foot", "ivory"],
};
const GOLD = ["gold-1", "gold-2", "gold-3"];
const LEAF = ["leaf-1", "leaf-2", "leaf-3", "gold-1"];

const colours = (names: string[]) => {
  const root = getComputedStyle(document.documentElement);
  return names.map((n) => root.getPropertyValue(`--${n}`).trim()).filter(Boolean);
};

/** The pouch trembling harder and harder: `beats` places to go through, always the same. */
function tremble(beats: number) {
  const at = (k: number) => Array.from({ length: beats }, (_, i) => {
    const force = ((i + 1) / beats) ** 1.7;
    return i === beats - 1 ? 0 : (i % 2 ? 1 : -1) * force * k * (0.7 + 0.3 * Math.sin(i * 7.3));
  });
  return { x: at(8), rotation: at(2.6), y: at(3).reverse() };
}

export function buildOpening(el: OpeningElements, pack: PendingPack, cat: Catalog, opts: OpeningOptions): gsap.core.Timeline {
  // What the club owns changes the tags only, which are drawn already: not what happens, nor when.
  const plan = planOpening(pack, {}, cat);
  const { reduced, stage, burst } = opts;
  const beats = rhythmOf(plan);
  const layout = layoutOf(plan.cards.length, plan.hero, stage);
  const middle = { x: stage.width / 2, y: stage.height * PACK_AT };

  let step = "";
  const tl = gsap.timeline({
    paused: true,
    onUpdate: () => {
      const now = tl.currentLabel();
      if (now === step) return;
      step = now;
      opts.onStep?.(now);
    },
  });

  const cue = (at: number, sfx: Sfx | null, touch: Haptic | null = null, o?: { volume?: number; rate?: number }) =>
    tl.call(() => {
      if (sfx) sound.play(sfx, o);
      if (touch) haptic(touch);
    }, undefined, Math.max(0.001, at));
  const throwFlakes = (at: number, names: string[], count: number, power: number, spot: { x: number; y: number }) =>
    tl.call(() => burst?.(spot.x, spot.y, { count, power, colors: colours(names) }), undefined, at);

  /** A spot as GSAP writes it on a card, whose own corner is at the top left of the screen. */
  const place = (i: number, s: Spot) => {
    const hero = layout.hero && i === 0;
    const w = hero ? layout.heroWidth : layout.cardWidth;
    const h = w * (hero || !layout.mini ? CARD_RATIO : MINI_RATIO);
    return { x: s.x - w / 2, y: s.y - h / 2, scale: s.scale, rotation: s.turn };
  };

  const firstHand = beats.hands[0]?.deal ?? beats.summary;
  tl.addLabel("idle", 0)
    .addLabel("burst", beats.burst)
    .addLabel("clues", beats.clues?.at ?? firstHand);
  if (beats.clues) {
    tl.addLabel("flag", beats.clues.flag).addLabel("badge", beats.clues.badge).addLabel("note", beats.clues.note);
  }
  tl.addLabel("reveal", beats.reveal?.at ?? firstHand);
  if (beats.reveal) {
    if (beats.reveal.turn > beats.reveal.hush) tl.addLabel("hush", beats.reveal.hush);
    tl.addLabel("turn", beats.reveal.turn);
  }
  tl.addLabel("fan", firstHand);

  /* Where everything starts. */
  gsap.set([el.dark, el.flash, el.seams, el.tear], { opacity: 0 });
  gsap.set(el.floor, { opacity: 0.8 });
  gsap.set(el.beam, { opacity: 0.55, scaleX: 1, transformOrigin: "50% 0%" });
  gsap.set([el.top, el.foot], { opacity: UNSEEN });
  if (el.clues) gsap.set([el.clues.flag, el.clues.badge, el.clues.note], { opacity: UNSEEN });
  /** The place each card of a hand has in it: the stars on the right, over the others, the best last. */
  const handSpot = new Map<number, Spot>();
  plan.hands.forEach((h) => {
    const cards = [...h.rest, ...h.stars];
    layout.hand(cards.length).forEach((s, k) => handSpot.set(cards[k]!, s));
  });
  el.cards.forEach((c, i) => {
    gsap.set(c.box, { ...place(i, handSpot.get(i) ?? layout.reveal), opacity: UNSEEN, zIndex: i === 0 && layout.hero ? 1 : 2 + i });
    gsap.set([c.back, c.front], { transformPerspective: 900 });
    gsap.set(c.front, { opacity: UNSEEN });
    // In the hand the cards are larger and close together: the tags keep the size they have in the summary.
    gsap.set(c.tag, { opacity: 0, scale: 1 / (handSpot.get(i)?.scale ?? 1), transformOrigin: "0% 0%" });
  });
  plan.hands.forEach((h) => [...h.rest, ...h.stars].forEach((i, k) => gsap.set(el.cards[i]!.box, { zIndex: 2 + k })));

  const flash = (at: number, force: number) =>
    tl.to(el.flash, { opacity: force, duration: 0.05, ease: "none" }, at).to(el.flash, { opacity: 0, duration: 0.5, ease: "expo.out" }, at + 0.07);
  const shock = (at: number, px: number) =>
    tl.to(el.scene, { keyframes: { y: [0, px, -px * 0.6, px * 0.35, -px * 0.15, 0] }, duration: 0.36, ease: "none" }, at);

  /** Turns a card over in `length` seconds; returns when its front comes to the eye. */
  const turnOver = (i: number, at: number, length: number) => {
    const { back, front, tag } = el.cards[i]!;
    const half = at + length * (reduced ? 0 : 0.4);
    if (reduced) {
      tl.to(front, { opacity: 1, duration: length }, at);
    } else {
      tl.to(back, { rotationY: 90, duration: length * 0.4, ease: "power2.in" }, at)
        .set(back, { opacity: 0 }, half)
        .set(front, { opacity: 1 }, half)
        .fromTo(front, { rotationY: -90 }, { rotationY: 0, duration: length * 0.6, ease: "back.out(1.6)", immediateRender: false }, half);
    }
    if (tag.dataset.kind === "sale") tl.to(tag, { opacity: 1, duration: 0.2 }, half + length * 0.4);
    return half;
  };

  /* The pouch: it trembles, the light comes through its seams, the tear runs across it. */
  const T = beats.burst;
  cue(0, "pack_shake", "light", { volume: 0.9 });
  cue(T - 1.2, "riser", null, { volume: 0.75, rate: 1.5 });
  if (reduced) {
    tl.to(el.seams, { opacity: 0.8, duration: T * 0.8 }, 0).to(el.pack, { opacity: 0, duration: 0.3 }, T).set(el.pack, AWAY, T + 0.31);
  } else {
    for (const at of [0.34, 0.6, 0.82, 1]) cue(at * T * 0.9, null, at < 0.7 ? "light" : "medium");
    tl.to(el.whole, { keyframes: tremble(24), duration: T, ease: "none" }, 0)
      .to(el.pack, { scale: 0.95, duration: T * 0.22, ease: "power2.out" }, 0)
      .to(el.pack, { scale: 1.07, duration: T * 0.78, ease: "power2.in" }, T * 0.22)
      .to(el.seams, { keyframes: { opacity: [0, 0.35, 0.15, 0.6, 0.4, 0.85, 0.7, 1] }, duration: T * 0.94, ease: "none" }, T * 0.06)
      .set(el.tear, { opacity: 1 }, T - 0.34)
      .fromTo(el.tear, { strokeDashoffset: 1, strokeWidth: 0.5 }, { strokeDashoffset: 0, strokeWidth: 1.9, duration: 0.34, ease: "power2.in", immediateRender: false }, T - 0.34)
      .set(el.whole, { autoAlpha: 0 }, T)
      .set([el.top, el.foot], { opacity: 1 }, T)
      .set([el.seams, el.tear], { opacity: 0 }, T + 0.04)
      // Each half is thrown its own way, across the tear, and falls.
      .to(el.top, { x: -stage.width * 0.62, rotation: -34, duration: 0.62, ease: "power2.out" }, T)
      .to(el.top, { keyframes: { y: [0, -stage.height * 0.2, -stage.height * 0.13] }, duration: 0.62, ease: "none" }, T)
      .to(el.foot, { x: stage.width * 0.6, rotation: 26, duration: 0.62, ease: "power2.out" }, T)
      .to(el.foot, { y: stage.height * 0.5, duration: 0.62, ease: "power1.in" }, T)
      .to([el.top, el.foot], { opacity: 0, duration: 0.24 }, T + 0.4)
      .set(el.pack, AWAY, T + 0.66);
    shock(T, 9);
    throwFlakes(T, [...FLAKES[pack.pack], ...(plan.hero ? GOLD : ["ivory"])], plan.hero ? 220 : 130, plan.hero ? 1.15 : 0.95, middle);
  }
  tl.to(el.dark, { opacity: DARK.charge, duration: T }, 0).to(el.beam, { opacity: 1, duration: T }, 0);
  flash(T, reduced ? 0.25 : 0.95);
  cue(T, "pack_burst", "heavy");
  tl.call(() => sound.swell(1.6, 160), undefined, T);

  /* The best card, when it is worth it: the lights go down, and each clue comes alone. */
  if (beats.clues && beats.reveal && el.clues) {
    const { clues, reveal } = beats;
    const star = plan.cards[0]!.card;
    const elite = star.rarity === 3;
    const hero = el.cards[0]!;
    const spot = place(0, layout.reveal);
    const out = 0.2;
    const show = (node: HTMLElement, at: number, end: number, from: gsap.TweenVars) => {
      tl.fromTo(node, { opacity: 0, ...(reduced ? {} : from) }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.32, ease: "power3.out", immediateRender: false }, at)
        .to(node, { opacity: 0, ...(reduced ? {} : { y: -26 }), duration: out, ease: "power2.in" }, end - out)
        .set(node, AWAY, end + 0.02);
    };

    tl.to(el.dark, { opacity: DARK.clues, duration: 0.5 }, T + 0.25)
      .to(el.rays, { opacity: 0.12, duration: 0.5 }, T + 0.25)
      .to(el.floor, { opacity: 0.42, duration: 0.5 }, T + 0.25)
      .to(el.beam, { scaleX: reduced ? 1 : 0.8, duration: 0.5, ease: "power2.inOut" }, T + 0.25);
    tl.call(() => sound.swell(0.7, 500), undefined, T + 0.4);
    // The other cards are drawn one after the other while the light goes down: the tear has enough to move.
    el.cards.slice(1).forEach(({ box }, i) => tl.set(box, AWAY, 0).set(box, { display: "block" }, clues.at + i * 0.07));

    show(el.clues.flag, clues.flag, clues.badge, { y: 34, scale: 0.94 });
    const { flag } = el.clues;
    const wind = { at: 0 };
    const blow = () => wave(flag, reduced ? 0 : wind.at);
    blow();
    tl.fromTo(wind, { at: 0 }, { at: clues.badge - clues.flag, duration: clues.badge - clues.flag, ease: "none", onUpdate: blow, immediateRender: false }, clues.flag);
    cue(clues.flag, "swap", "light", { volume: 0.9, rate: 0.85 });
    show(el.clues.badge, clues.badge, clues.note, { scale: 1.35 });
    tl.fromTo(el.clues.chalk, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: reduced ? 0.01 : 0.55, ease: "power2.inOut", immediateRender: false }, clues.badge);
    cue(clues.badge, "swap", "light", { volume: 0.9, rate: 0.72 });
    cue(clues.badge + 0.2, "chance_ooh", null, { volume: 0.4 });
    show(el.clues.note, clues.note, reveal.at + 0.02, { scale: 0.9 });
    climb(tl, el.clues.note, star.note, clues.note, (reveal.at - clues.note) * 0.74, reduced);
    cue(clues.note, "riser", null, { volume: 0.6, rate: 2.4 / ((reveal.at - clues.note) * 1.25) });
    tl.call(() => sound.swell(1.45, (reveal.at - clues.note) * 1000), undefined, clues.note);

    // The card, face down.
    const enters = reveal.hush - reveal.at;
    tl.fromTo(hero.box, { opacity: 0 }, { opacity: 1, duration: reduced ? enters * 0.8 : 0.1, immediateRender: false }, reveal.at);
    if (!reduced) {
      tl.fromTo(hero.box, { y: spot.y - stage.height * 0.24, scale: 1.16 },
        { y: spot.y, scale: spot.scale, duration: enters * 0.84, ease: "power3.out", immediateRender: false }, reveal.at);
    }
    cue(reveal.at + 0.05, "swap", "medium", { rate: 0.7 });
    // Before an Élite, the crowd holds its breath.
    if (elite) tl.call(() => sound.swell(0, 140), undefined, reveal.hush - 0.06);

    cue(reveal.turn, "card_flip", "light");
    if (!reduced) {
      tl.to(hero.box, { scale: 1.1, duration: TURN * 0.4, ease: "power2.in" }, reveal.turn)
        .to(hero.box, { scale: 1, duration: TURN * 0.7, ease: "power2.out" }, reveal.turn + TURN * 0.4);
    }
    const seen = turnOver(0, reveal.turn, TURN);
    flash(seen, reduced ? 0.12 : elite ? 0.8 : 0.4);
    tl.to(el.dark, { opacity: DARK.lit, duration: 0.5 }, seen)
      .to(el.rays, { opacity: 1, duration: 0.5 }, seen)
      .to(el.floor, { opacity: 1, duration: 0.3 }, seen)
      .to(el.beam, { scaleX: 1, duration: 0.4, ease: "power2.out" }, seen);
    cue(seen, "reveal_impact", elite ? "heavy" : "medium", { volume: elite ? 1 : 0.8 });
    if (elite) {
      cue(seen + 0.05, "goal_roar", null, { volume: 0.9 });
      cue(seen + 0.35, "sparkle", "success", { volume: 0.8 });
    } else {
      cue(seen + 0.08, "sparkle", null, { volume: 0.4 });
    }
    tl.call(() => sound.swell(elite ? 1.6 : 1.3, 120), undefined, seen);
    if (!reduced) {
      if (elite) shock(seen, 7);
      throwFlakes(seen, elite ? LEAF : GOLD, elite ? 260 : 90, elite ? 1.2 : 0.8, layout.reveal);
      // The light goes across it: its reflections follow the same figure as a phone that leans (card.css). It is given to
      // the three that read it, not to the card: the whole of it would be worked out again at every frame.
      const mirrors = [...hero.front.querySelectorAll<HTMLElement>(".card-sheen i, .card-bust, .card-glare i")];
      const across = elite ? 1.2 : 0.9;
      tl.fromTo(mirrors, { "--tilt-x": -1 }, { "--tilt-x": 1, duration: across, ease: "sine.inOut", immediateRender: false }, seen)
        .to(mirrors, { "--tilt-x": 0, duration: 0.7, ease: "sine.inOut" }, seen + across)
        .set(mirrors, { clearProps: "--tilt-x" }, seen + across + 0.71);
    }
    if (beats.hands.length) {
      tl.to(hero.box, { ...place(0, layout.summary[0]!), duration: reduced ? 0.01 : 0.55, ease: "power3.inOut" }, firstHand);
      tl.call(() => sound.swell(0.9, 900), undefined, firstHand);
    }
  } else {
    tl.to(el.dark, { opacity: DARK.plain, duration: 0.4 }, T + 0.1);
  }

  /* The others, hand after hand. */
  plan.hands.forEach((hand, n) => {
    const b = beats.hands[n]!;
    const cards = [...hand.rest, ...hand.stars];
    if (n > 0) tl.addLabel(`hand-${n + 1}`, b.deal);
    cue(b.deal, "swap", "light");
    cards.forEach((i, k) => {
      const { box } = el.cards[i]!;
      const to = place(i, handSpot.get(i)!);
      const start = b.deal + k * 0.035;
      if (reduced) {
        tl.fromTo(box, { ...to, opacity: 0 }, { ...to, opacity: 1, duration: 0.3, immediateRender: false }, start);
        return;
      }
      // Out of the torn pouch, or dealt from below the screen when the best card holds the light.
      const from = layout.hero
        ? { x: to.x, y: stage.height + 40, rotation: to.rotation * 2.4, scale: to.scale }
        : { ...place(i, { ...middle, scale: to.scale * 0.42, turn: 0 }) };
      tl.fromTo(box, { ...from, opacity: 1 }, { ...to, opacity: 1, duration: 0.42, ease: layout.hero ? "back.out(1.1)" : "back.out(1.5)", immediateRender: false }, start);
    });

    // An Or or an Élite of the hand rises, turns over, and goes back to its place.
    hand.stars.forEach((i, k) => {
      const { at, turn } = b.stars[k]!;
      const next = b.stars[k + 1]?.at ?? b.rest ?? b.end;
      const { box } = el.cards[i]!;
      const elite = plan.cards[i]!.card.rarity === 3;
      const home = place(i, handSpot.get(i)!);
      const length = Math.min(0.42, (next - turn) * 0.7);
      tl.addLabel(`star-${n + 1}-${k + 1}`, at);
      if (!reduced) {
        tl.set(box, { zIndex: 20 + k }, at)
          .to(box, { y: home.y - 34, scale: home.scale * 1.12, rotation: 0, duration: Math.min(0.2, length * 0.5), ease: "power2.out" }, at)
          .to(box, { ...home, duration: 0.24, ease: "power2.inOut" }, next - 0.06)
          .set(box, { zIndex: 2 + hand.rest.length + k }, next + 0.04);
        throwFlakes(turn + length * 0.4, elite ? LEAF : GOLD, elite ? 120 : 45, elite ? 0.85 : 0.55, handSpot.get(i)!);
      }
      if (elite) tl.call(() => sound.swell(0, 100), undefined, at);
      const seen = turnOver(i, turn, length);
      flash(seen, reduced ? 0.08 : elite ? 0.45 : 0.16);
      cue(seen, "reveal_impact", elite ? "heavy" : "medium", { volume: elite ? 0.9 : 0.55, rate: 1.06 });
      if (elite) tl.call(() => sound.swell(1.5, 100), undefined, seen);
    });

    if (b.rest !== null) {
      if (hand.stars.length) tl.addLabel(`rest-${n + 1}`, b.rest);
      hand.rest.forEach((i, k) => turnOver(i, b.rest! + k * 0.045, 0.4));
      cue(b.rest, "card_flip", "medium");
      cue(b.rest + 0.14, "card_flip", null, { volume: 0.5, rate: 1.12 });
    }
    // Another hand comes: this one is put down.
    if (n < plan.hands.length - 1) {
      cards.forEach((i, k) => {
        tl.to(el.cards[i]!.box, reduced ? { opacity: 0, duration: 0.2 } : { y: stage.height + 60, duration: 0.3, ease: "power2.in" }, b.end - 0.12 + k * 0.02);
      });
    }
  });

  /* Everything finds its place. */
  tl.addLabel("summary", beats.summary);
  const S = beats.summary;
  el.cards.forEach((c, i) => {
    const to = place(i, layout.summary[i]!);
    const wait = Math.min(0.12, i * 0.012);
    if (reduced) {
      if (i > 0 || !layout.hero) tl.set(c.box, { ...to, opacity: 0 }, S);
      tl.to(c.box, { ...to, opacity: 1, duration: 0.3 }, S + 0.01);
    } else {
      tl.to(c.box, { ...to, opacity: 1, duration: 0.5, ease: "power3.inOut" }, S + wait);
    }
    if (handSpot.has(i)) tl.to(c.tag, { scale: 1, duration: 0.5, ease: "power3.inOut" }, S + (reduced ? 0 : wait));
    tl.to(c.tag, { opacity: 1, duration: 0.2 }, S + 0.46 + wait / 2);
  });
  tl.to(el.dark, { opacity: 0.78, duration: 0.5 }, S).to(el.beam, { opacity: 0.55, duration: 0.5 }, S);
  cue(S, "swap", "light", { volume: 0.7, rate: 0.9 });
  tl.call(() => sound.swell(0.6, 1200), undefined, S);
  tl.to({}, { duration: 0.01 }, Math.max(S + 0.69, beats.end - 0.01));
  return tl;
}

/** Height of the pack's middle on the screen, as a share of it: also in pack-opening.css. */
export const PACK_AT = 0.44;

/** The rating climbs, slower and slower, with a tick at each figure, and lands. */
function climb(tl: gsap.core.Timeline, node: HTMLElement, note: number, at: number, length: number, reduced: boolean) {
  const from = Math.max(1, note - 28);
  const count = { value: from };
  let shown = note;
  const write = () => {
    const v = Math.round(count.value);
    if (v === shown) return;
    shown = v;
    node.textContent = String(v);
    if (v > from) sound.play("tap", { volume: 0.35, rate: 0.8 + ((v - from) / (note - from)) * 0.9 });
  };
  tl.fromTo(count, { value: reduced ? note : from }, { value: note, duration: length, ease: "power2.out", onUpdate: write, onComplete: write, immediateRender: false }, at);
  tl.call(() => {
    haptic("medium");
    sound.play("confirm", { volume: 0.7 });
  }, undefined, at + length);
  if (!reduced) tl.fromTo(node, { scale: 1.16 }, { scale: 1, duration: 0.24, ease: "power3.out", immediateRender: false }, at + length);
}
