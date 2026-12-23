/**
 * The opening of a pack as one timeline, from the touch to the summary: its top is cut off, its cards come out one by
 * one, from the weakest to the best; an Or or an Élite is announced by its clues, alone in the light, then turns over;
 * all of them settle in the summary. When each thing happens is worked out in rhythm.ts, where it stands in layout.ts.
 *
 * The cut is a stretch of this timeline like the others: it plays by itself after a touch, and a finger that cuts moves
 * the playhead along it (PackOpening.tsx, foil.ts).
 *
 * Labels, in order: idle, cut, cards, clues, reveal, summary, always all there; and, for a pack that has them, card-2 to
 * card-n, flag, badge, note, hush and turn in between. What a pack does not have is at the time of what follows.
 */
import { gsap } from "gsap";
import type { Catalog } from "../../data/types";
import type { PackId, PendingPack } from "../../economy/packs";
import { planOpening } from "../../economy/opening";
import { haptic, type Haptic } from "../../fx/haptics";
import { sound, type Sfx } from "../../fx/sound";
import { bladeAt, createCutter, type FoilParts, type FoilState } from "./cutter";
import { wave } from "./flag";
import { CUT_FOR, CUT_Y, PICTURE, timeOf } from "./foil";
import { CARD_RATIO, layoutOf, MINI_RATIO, type Spot, type StageSize } from "./layout";
import { rhythmOf, stepAt, TRAVEL, TURN } from "./rhythm";

/** A card with its two sides, or only its front when it never shows its back. */
export interface Sides { box: HTMLElement; back: HTMLElement | null; front: HTMLElement }
/** A card at its place in the row and in the summary, with its tag. */
export interface CardElements extends Sides { tag: HTMLElement }

export interface OpeningElements {
  /** Everything that a shock shakes. */
  scene: HTMLElement;
  rays: HTMLElement;
  dark: HTMLElement;
  floor: HTMLElement;
  beam: HTMLElement;
  /** The pouch: what is behind the cards that come out of it, and what is in front of them. */
  pack: HTMLElement;
  front: HTMLElement;
  /** What lets it float, in both: it comes to rest there once it is open. */
  floats: HTMLElement[];
  /** The pouch as it is before the cut. */
  whole: HTMLElement;
  foil: FoilParts;
  /** The light in the mouth before an Argent, and before an Or or an Élite. */
  glows: { silver: HTMLElement; gold: HTMLElement };
  flash: HTMLElement;
  /** Null for a pack without Or or Élite. */
  clues: { flag: HTMLElement; badge: HTMLElement; chalk: SVGElement; note: HTMLElement } | null;
  /** By their places in the plan; the ones that come out of the pouch, large, are `shows`. */
  cards: CardElements[];
  shows: Map<number, Sides>;
}

export interface Opening {
  timeline: gsap.core.Timeline;
  /** The way of the cut is set here before it starts. */
  foil: FoilState;
  /** Paints the foil once before it is needed: its pictures are then at hand. */
  warm(): void;
}

type Burst = (x: number, y: number, o: { count: number; colors: string[]; power: number }) => void;
export interface OpeningOptions {
  reduced: boolean;
  stage: StageSize;
  /** Throws flakes from a point of the screen (useBurst). */
  burst?: Burst;
  /** The same for the few that the blade throws, near the cut. */
  chip?: Burst;
  /** Called with each label as it is reached. */
  onStep?: (label: string) => void;
}

/** Painted ahead of time: what is about to come is there already, so that nothing is drawn at the last moment. */
const UNSEEN = 0.001;
/** What has had its moment, or is far from it, is not there at all: every layer costs time at every frame. A new object
 *  each time: GSAP keeps and changes the one it is given. */
const gone = () => ({ display: "none" });
/** How dark the stand is: behind the cut, behind the cards, behind the clues, behind the best card. */
const DARK = { cut: 0.4, cards: 0.66, clues: 0.93, lit: 0.6 };
/** The row is seen whole for a moment before it leaves the stage to the clues. */
const ROW_STAYS = TRAVEL + 0.2;
/** Bites of the blade along the cut: each one is heard and felt. */
const BITES = 12;
/** What stands over what among the cards: behind the front foil, over it, in the row, on the way to it. */
const LEVEL = { inside: 5, show: 60, row: 20, best: 90 };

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

export function buildOpening(el: OpeningElements, pack: PendingPack, cat: Catalog, opts: OpeningOptions): Opening {
  // What the club owns changes the tags only, which are drawn already: not what happens, nor when.
  const plan = planOpening(pack, {}, cat);
  const { reduced, stage, burst, chip } = opts;
  const beats = rhythmOf(plan);
  const layout = layoutOf(plan.cards.length, plan.hero, stage);
  const unit = stage.pack.width / PICTURE.width;
  const pouch = [el.pack, el.front];

  let step = "";
  const tl = gsap.timeline({
    paused: true,
    onUpdate: () => {
      const now = stepAt(tl.labels, tl.time());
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

  const { cut, off, open, empty } = beats;
  const S = beats.summary;
  tl.addLabel("idle", 0).addLabel("cut", cut).addLabel("cards", beats.cards.length ? open : (beats.clues?.at ?? S));
  beats.cards.slice(1).forEach(({ at }, k) => tl.addLabel(`card-${k + 2}`, at));
  tl.addLabel("clues", beats.clues?.at ?? S);
  if (beats.clues) {
    tl.addLabel("flag", beats.clues.flag).addLabel("badge", beats.clues.badge).addLabel("note", beats.clues.note);
  }
  tl.addLabel("reveal", beats.reveal?.at ?? S);
  if (beats.reveal) {
    if (beats.reveal.turn > beats.reveal.hush) tl.addLabel("hush", beats.reveal.hush);
    tl.addLabel("turn", beats.reveal.turn);
  }
  tl.addLabel("summary", S);

  /* Where everything starts. */
  const { mouth, slit } = el.foil;
  const lights = [el.glows.silver, el.glows.gold];
  gsap.set([el.dark, el.flash, mouth, slit, ...lights], { opacity: 0 });
  gsap.set(lights, { scaleY: 0.4, transformOrigin: "50% 89.3%" });
  gsap.set(el.front, { autoAlpha: 0 });
  gsap.set(pouch, { transformOrigin: "50% 100%" });
  gsap.set(el.floor, { opacity: 0.8 });
  gsap.set(el.beam, { opacity: 0.55, scaleX: 1, transformOrigin: "50% 0%" });
  if (el.clues) gsap.set([el.clues.flag, el.clues.badge, el.clues.note], { opacity: UNSEEN });
  el.cards.forEach((c, i) => {
    const hero = layout.hero && i === 0;
    gsap.set(c.box, { ...place(i, layout.reveal), opacity: UNSEEN, zIndex: hero ? LEVEL.best : LEVEL.row });
    if (hero) gsap.set([c.back, c.front], { transformPerspective: 900 });
    if (hero) gsap.set(c.front, { opacity: UNSEEN });
    gsap.set(c.tag, { opacity: 0 });
  });
  const showAt = (s: Spot) => ({
    x: s.x - layout.showWidth / 2, y: s.y - (layout.showWidth * CARD_RATIO) / 2, scale: s.scale, rotation: s.turn,
  });
  el.shows.forEach(({ box, back, front }) => {
    gsap.set(box, { ...showAt(reduced ? layout.show : layout.hidden), opacity: UNSEEN, zIndex: LEVEL.inside });
    if (back) gsap.set([back, front], { transformPerspective: 900 });
    if (back) gsap.set(front, { opacity: UNSEEN });
  });

  const flash = (at: number, force: number) =>
    tl.to(el.flash, { opacity: force, duration: 0.05, ease: "none" }, at).to(el.flash, { opacity: 0, duration: 0.5, ease: "expo.out" }, at + 0.07);
  const shock = (at: number, px: number) =>
    tl.to(el.scene, { keyframes: { y: [0, px, -px * 0.6, px * 0.35, -px * 0.15, 0] }, duration: 0.36, ease: "none" }, at);

  /** Turns a card over in `length` seconds; returns when its front comes to the eye. */
  const turnOver = ({ back, front }: Sides, at: number, length: number) => {
    const half = at + length * (reduced ? 0 : 0.4);
    if (reduced) {
      tl.to(front, { opacity: 1, duration: length }, at);
    } else {
      tl.to(back, { rotationY: 90, duration: length * 0.4, ease: "power2.in" }, at)
        .set(back, { opacity: 0 }, half)
        .set(front, { opacity: 1 }, half)
        .fromTo(front, { rotationY: -90 }, { rotationY: 0, duration: length * 0.6, ease: "back.out(1.6)", immediateRender: false }, half);
    }
    return half;
  };

  /* The cut: the strip curls away behind the blade, and the light comes out of the slit. */
  const foil: FoilState = { p: 0, dir: 1, open: 0, fly: 0 };
  const paint = createCutter(el.foil, stage.pack.width);
  const draw = () => paint(foil);
  const cutAt = { x: stage.width / 2, y: stage.pack.top + CUT_Y * unit };
  const tip = () => ({ ...cutAt, x: (stage.width - stage.pack.width) / 2 + bladeAt(foil) * unit });
  const flakes = colours(FLAKES[pack.pack]);
  cue(0.001, null, "light");
  // The whole pouch gives way to the same one in pieces.
  tl.call(draw, undefined, cut - 0.02)
    .set(el.whole, { autoAlpha: 0 }, cut)
    .set(el.front, { autoAlpha: 1 }, cut)
    .set(mouth, { opacity: 1 }, cut)
    .to(slit, { opacity: 1, duration: 0.12 }, cut)
    .to(foil, { p: 1, duration: CUT_FOR, ease: "sine.inOut", onUpdate: draw }, cut)
    .to(foil, { open: 0.42, duration: CUT_FOR, ease: "power1.in" }, cut)
    .to(el.dark, { opacity: DARK.cut, duration: CUT_FOR }, cut)
    .to(el.beam, { opacity: 0.8, duration: CUT_FOR }, cut);
  for (let k = 0; k < BITES; k++) {
    const at = cut + timeOf((k + 0.3) / BITES);
    cue(at, "foil_cut", k % 2 ? "selection" : "light", { volume: 0.5 + 0.3 * (k / BITES), rate: 0.86 + 0.34 * (k / BITES) });
    if (k > 0) tl.call(() => chip?.(tip().x, tip().y, { count: 5, power: 0.42, colors: flakes }), undefined, at);
  }

  /* The strip comes off: it flies away winding up, the light bursts out of the mouth, and the pouch goes down under it. */
  cue(off, "pack_burst", "heavy", { volume: 0.8 });
  cue(off + 0.12, "pack_shake", null, { volume: 0.45, rate: 1.15 });
  tl.call(() => sound.swell(1.35, 160), undefined, off);
  flash(off, reduced ? 0.12 : 0.3);
  throwFlakes(off, [...FLAKES[pack.pack], "ivory"], 70, 0.8, cutAt);
  tl.to(foil, { open: 1, duration: 0.5, ease: "back.out(2.2)", onUpdate: draw }, off)
    .to(slit, { opacity: 0, duration: 0.55, ease: "power2.in" }, off + 0.08)
    .to(el.dark, { opacity: DARK.cards, duration: 0.5 }, off)
    .to(el.beam, { opacity: 1, duration: 0.2 }, off)
    // Low enough for the light of the mouth to be read.
    .to(el.beam, { opacity: 0.5, duration: 0.6 }, off + 0.3);
  const { strip } = el.foil;
  if (reduced) {
    tl.to(strip, { opacity: 0, duration: 0.2 }, off)
      .to(pouch, { opacity: 0, duration: 0.2 }, off + 0.1)
      .set(pouch, { y: layout.sink }, off + 0.31)
      .to(pouch, { opacity: 1, duration: 0.25 }, off + 0.32);
  } else {
    // Which way it was cut is known by then.
    const away = (k: number) => () => foil.dir * k;
    tl.set(strip, { transformOrigin: () => `${bladeAt(foil) * unit}px ${(CUT_Y - 30) * unit}px` }, off)
      .to(foil, { fly: 1, duration: 0.6, ease: "power2.out" }, off)
      // Up, over, and down past the side of the pouch: it stays in sight all the way.
      .to(strip, { x: away(stage.width * 0.13), duration: 0.84, ease: "sine.out" }, off)
      .to(strip, { y: -stage.height * 0.085, duration: 0.34, ease: "power2.out" }, off)
      .to(strip, { y: stage.height * 0.16, duration: 0.5, ease: "power2.in" }, off + 0.34)
      .to(strip, { rotation: away(170), scale: 1.35, duration: 0.84, ease: "sine.out" }, off)
      .to(strip, { opacity: 0, duration: 0.16 }, off + 0.68)
      // The hand gives as the foil lets go, then takes the pouch down.
      .to(pouch, { keyframes: { rotation: [0, 1.6, -0.9, 0.4, 0] }, duration: 0.42, ease: "none" }, off)
      .to(pouch, { y: layout.sink, duration: open - off + 0.06, ease: "power3.inOut" }, off + 0.02)
      .to(el.floats, { y: 0, duration: open - off, ease: "power2.inOut" }, off)
      .to(el.floor, { y: 26, duration: open - off + 0.06, ease: "power3.inOut" }, off + 0.02);
  }
  tl.set(strip, gone(), off + 0.87).set(slit, gone(), off + 0.66);

  /* The cards, one by one. */
  const last = beats.cards.length - 1;
  beats.cards.forEach((b, k) => {
    const { card: c, sale } = plan.cards[b.card]!;
    const { rarity } = c;
    const show = el.shows.get(b.card)!;
    const at = el.cards[b.card]!;
    const straight = !plan.hero && k === last;
    const to = straight ? layout.summary[b.card]! : layout.row[k]!;
    const time = b.there - b.rise;
    const next = beats.cards[k + 1];
    // Drawn out of sight a little before they are needed, one at a time: large while the one before is looked at (the
    // first one while the strip flies), small while the large one is.
    gsap.set([show.box, at.box], gone());
    tl.set(show.box, { display: "block" }, k === 0 ? off + 0.35 : beats.cards[k - 1]!.there + 0.04)
      .set(at.box, { display: "block" }, b.there + 0.1);

    if (rarity > 0) {
      const light = lights[rarity === 1 ? 0 : 1]!;
      // It carries the card until it is there, and an Or or an Élite until it has turned over.
      const until = b.turn === null ? b.there - time * 0.2 : b.turn + 0.2;
      tl.to(light, { opacity: 1, scaleY: rarity === 1 ? 0.95 : 1.2, duration: b.rise - b.at + time * 0.3, ease: "power2.out" }, b.at)
        .to(light, { opacity: 0, scaleY: 0.4, duration: Math.min(0.32, b.leave - until), ease: "power1.in" }, until);
      if (rarity > 1) cue(b.at, "sparkle", "light", { volume: 0.35, rate: 1.2 });
    }

    if (reduced) {
      tl.to(show.box, { opacity: 1, duration: 0.2 }, b.rise);
    } else {
      // Up out of the mouth, then towards the player, in one breath.
      tl.set(show.box, { opacity: 1 }, b.rise)
        .fromTo(show.box, { y: showAt(layout.hidden).y, rotation: k % 2 ? 1.6 : -1.6 },
          { y: showAt(layout.show).y, rotation: 0, duration: time, ease: "power3.out", immediateRender: false }, b.rise)
        .fromTo(show.box, { scale: layout.hidden.scale }, { scale: 1, duration: time * 0.72, ease: "back.out(1.5)", immediateRender: false }, b.rise + time * 0.4);
      tl.to(pouch, { keyframes: { scaleY: [1, 0.985, 1.006, 1] }, duration: time, ease: "none" }, b.rise);
    }
    tl.set(show.box, { zIndex: LEVEL.show + k }, b.there);
    // Nothing stands still in the hand.
    if (!reduced) tl.to(show.box, { y: showAt(layout.show).y - 6, duration: b.leave - b.there, ease: "sine.inOut" }, b.there);
    cue(b.rise, "swap", "light", { volume: 0.85, rate: 0.92 + Math.min(0.3, k * 0.03) });

    if (b.turn !== null) {
      const elite = rarity === 3;
      if (elite) tl.call(() => sound.swell(0, 100), undefined, b.there);
      cue(b.turn, "card_flip", "light");
      const seen = turnOver(show, b.turn, Math.min(0.46, (b.leave - b.turn) * 0.6));
      flash(seen, reduced ? 0.08 : elite ? 0.45 : 0.18);
      cue(seen, "reveal_impact", elite ? "heavy" : "medium", { volume: elite ? 0.9 : 0.55, rate: 1.06 });
      if (elite) tl.call(() => sound.swell(1.5, 100), undefined, seen);
      throwFlakes(seen, elite ? LEAF : GOLD, elite ? 120 : 50, elite ? 0.9 : 0.65, layout.show);
    }

    // To its place: it shrinks into the card that stands there from then on.
    const travel = straight ? 0.5 : Math.min(TRAVEL, next ? (next.leave - next.at) * 0.85 : TRAVEL);
    const landed = b.leave + travel;
    const home = place(b.card, to);
    const wide = layout.cardWidth / layout.showWidth;
    tl.set(at.box, { ...home, zIndex: LEVEL.row + k }, b.leave - 0.01);
    if (reduced) {
      tl.to(show.box, { opacity: 0, duration: 0.2 }, b.leave).to(at.box, { opacity: 1, duration: 0.2 }, b.leave);
    } else {
      tl.to(show.box, { ...showAt({ ...to, scale: wide }), duration: travel, ease: straight ? "power3.inOut" : "power2.inOut" }, b.leave)
        .to(at.box, { opacity: 1, duration: travel * 0.24, ease: "none" }, landed - travel * 0.26)
        .to(show.box, { opacity: 0, duration: 0.07, ease: "none" }, landed - 0.02);
      if (!straight) tl.fromTo(at.box, { scale: 1.1 }, { scale: 1, duration: 0.2, ease: "back.out(2)", immediateRender: false }, landed - 0.01);
    }
    tl.set(show.box, gone(), landed + 0.21);
    if (!straight) {
      cue(landed, sale === null ? "tap" : "coin", null, { volume: sale === null ? 0.5 : 0.4 });
      tl.fromTo(at.tag, { opacity: 0, y: reduced ? 0 : -5 }, { opacity: 1, y: 0, duration: 0.14, immediateRender: false }, landed);
      // Side by side the tags all stay; overlapping, each gives way to the next.
      const after = beats.cards[k + 1];
      if (layout.crowded && after && !(k + 1 === last && !plan.hero)) tl.to(at.tag, { opacity: 0, duration: 0.1 }, after.leave + 0.1);
    }
  });

  /* The pouch is empty: it goes, and leaves the stage to what comes. */
  if (reduced) tl.to(pouch, { opacity: 0, duration: 0.25 }, empty);
  else tl.to(pouch, { y: stage.height - stage.pack.top + 20, rotation: -7, duration: 0.42, ease: "power2.in" }, empty);
  tl.set(pouch, gone(), empty + 0.43);

  /* The best card, when it is worth it: the lights go down, and each clue comes alone. */
  if (beats.clues && beats.reveal && el.clues) {
    const { clues, reveal } = beats;
    const D = clues.at;
    const star = plan.cards[0]!.card;
    const elite = star.rarity === 3;
    const hero = el.cards[0]!;
    const spot = place(0, layout.reveal);
    const out = 0.2;
    const show = (node: HTMLElement, at: number, end: number, from: gsap.TweenVars) => {
      tl.fromTo(node, { opacity: 0, ...(reduced ? {} : from) }, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.32, ease: "power3.out", immediateRender: false }, at)
        .to(node, { opacity: 0, ...(reduced ? {} : { y: -26 }), duration: out, ease: "power2.in" }, end - out)
        .set(node, gone(), end + 0.02);
    };

    tl.to(el.dark, { opacity: DARK.clues, duration: 0.5 }, D)
      .to(el.rays, { opacity: 0.12, duration: 0.5 }, D)
      .to(el.floor, { opacity: 0.42, duration: 0.5 }, D)
      .to(el.beam, { opacity: 1, scaleX: reduced ? 1 : 0.8, duration: 0.5, ease: "power2.inOut" }, D);
    tl.call(() => sound.swell(0.7, 500), undefined, D);
    // The row leaves the light to the clues: it comes back with the summary.
    const row = beats.cards.map((b) => el.cards[b.card]!.box);
    if (row.length) {
      tl.to(row, reduced ? { opacity: 0, duration: 0.2 } : { y: stage.height + 30, duration: 0.26, ease: "power2.in" }, D + ROW_STAYS)
        .set(row, gone(), D + ROW_STAYS + 0.27);
    }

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
    const seen = turnOver(hero, reveal.turn, TURN);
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
    tl.call(() => sound.swell(0.9, 900), undefined, S);
  }

  /* Everything finds its place. */
  el.cards.forEach((c, i) => {
    const to = place(i, layout.summary[i]!);
    const hero = layout.hero && i === 0;
    const straight = !plan.hero && beats.cards[last]?.card === i;
    // The last card of a pack without Or is on its way there already.
    const wait = hero ? 0 : Math.min(0.12, i * 0.012);
    if (reduced) {
      if (!hero) tl.set(c.box, { ...to, opacity: 0, display: "block" }, S);
      tl.to(c.box, { ...to, opacity: 1, duration: 0.3 }, S + 0.01);
    } else if (!straight) {
      if (plan.hero && !hero) tl.set(c.box, { ...to, y: stage.height + 30, display: "block" }, S);
      tl.to(c.box, { ...to, opacity: 1, duration: 0.5, ease: hero ? "power3.inOut" : "power3.out" }, S + wait + (plan.hero && !hero ? 0.1 : 0));
    }
    tl.to(c.tag, { opacity: 1, y: 0, duration: 0.2 }, S + 0.46 + wait / 2);
  });
  tl.to(el.dark, { opacity: 0.78, duration: 0.5 }, S).to(el.beam, { opacity: 0.55, duration: 0.5 }, S);
  cue(S, "swap", "light", { volume: 0.7, rate: 0.9 });
  tl.call(() => sound.swell(0.6, 1200), undefined, S);
  tl.to({}, { duration: 0.01 }, Math.max(S + 0.69, beats.end - 0.01));
  return { timeline: tl, foil, warm: draw };
}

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
