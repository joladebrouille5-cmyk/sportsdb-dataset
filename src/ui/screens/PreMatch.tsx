import gsap from "gsap";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered, useScreenLeft } from "../../app/Stage";
import { useGame } from "../../core/store";
import type { Card } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { TACTICS } from "../../match/sports/foot/tactics";
import type { TacticId } from "../../match/sports/foot/types";
import { startNextSeason } from "../../modes/season";
import { CoachMark } from "../coach/CoachMarks";
import { Button, usePressed } from "../components/Button";
import { CrestView } from "../components/CrestView";
import type { SideColours } from "../match/colours";
import { duelOf, HABIT, type DuelLine } from "../match/foot/duel";
import { TacticBoard } from "../match/foot/TacticBoard";
import { useGroundSound } from "../match/groundSound";
import { prepareMatchday, useMatchday, withTactic, type Matchday } from "../match/matchday";
import { Poster, posterColours } from "../match/Poster";
import { posterFold, type Spread } from "../match/posterFold";
import "../match/prematch.css";

/** The match to come: read from the season of the save, and the first season drawn when there is none. */
export function PreMatch() {
  const go = useNav((s) => s.go);
  const [{ season, day }] = useState(() => {
    const { save, catalog } = useGame.getState();
    if (!catalog) return { season: save, day: "season" as const };
    const season = save.season ? save : startNextSeason(save, catalog, Date.now());
    return { season, day: prepareMatchday(season, catalog) };
  });
  useEffect(() => {
    if (season !== useGame.getState().save) useGame.getState().update(() => season);
    if (typeof day === "string") go({ t: "tab", tab: day });
  }, [season, day, go]);
  return typeof day === "string" ? null : <Presentation day={day} />;
}

/** The poster: one club high, the other low, and the plate between them. */
const SPREAD: Spread = { top: 0.6, lean: 0.28, gap: 0.08, clubs: [[0.27, 0.26], [0.73, 0.71]], scale: 1.62, plate: [0.49, 1.3] };
const ORDER = ["pressing", "equilibre", "contre"] as const satisfies readonly TacticId[];

/**
 * The two clubs fill the screen, each in its colours, on either side of a slice of the stadium; then they go up and
 * leave the screen to the players, line against line, and to the coach. A tap goes straight to the end.
 */
function Presentation({ day }: { day: Matchday }) {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const left = useScreenLeft();
  const rookie = useGame((s) => s.save.stats.matches === 0);
  const reduce = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const intro = useRef<gsap.core.Timeline>(undefined);
  /** Until the presentation is over a tap only ends it: what it would press is not on view yet. */
  const [showing, setShowing] = useState(!reduce);
  const [tactic, setTactic] = useState<TacticId>(() => useMatchday.getState().tactic);
  const { setup, side, colours, division, round } = day;
  const rival = side === "home" ? setup.away : setup.home;
  const teams = [setup.home, setup.away] as const;
  const lines = useMemo(() => duelOf(day), [day]);

  useLayoutEffect(() => {
    if (reduce) return;
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const poster = posterFold(el, SPREAD);
    const context = gsap.context(() => {
      const tl = (intro.current = gsap.timeline({ paused: true, onComplete: () => setShowing(false) }));
      const say = (name: Parameters<typeof sound.play>[0], volume: number, rate = 1) => () => sound.play(name, { volume, rate });
      const up = 1.5;
      poster.spread();
      q(".poster-slab").forEach((e, i) => tl.fromTo(e, { xPercent: i ? 104 : -104 }, { xPercent: 0, duration: 0.46, ease: "expo.out" }, 0.05));
      tl.call(say("reveal_impact", 0.7), undefined, 0.2);
      q(".poster-club").forEach((c, i) => {
        tl.fromTo(c, { scale: 1.2, opacity: 0 }, { scale: SPREAD.scale, opacity: 1, duration: 0.44, ease: "back.out(1.8)" }, 0.24 + i * 0.1);
      });
      tl.fromTo(q(".poster-plate"), { opacity: 0 }, { opacity: 1, duration: 0.24 }, 0.55);
      poster.fold(tl, up);
      tl.call(say("swap", 0.7), undefined, up + 0.1)
        .fromTo(q(".poster-back"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, up + 0.5);
      q<HTMLElement>(".duel").forEach((row, i) => {
        const r = gsap.utils.selector(row);
        const at = up + 0.46 + i * 0.26;
        tl.fromTo(row, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01 }, at)
          .fromTo(r('.duel-face[data-side="0"]'), { xPercent: -120 }, { xPercent: 0, duration: 0.5, ease: "expo.out" }, at)
          .fromTo(r('.duel-face[data-side="1"]'), { xPercent: 120 }, { xPercent: 0, duration: 0.5, ease: "expo.out" }, at)
          .fromTo(r(".duel-bar i"), { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "expo.out" }, at + 0.16)
          .call(say("swap", 0.4, 1 + i * 0.12), undefined, at);
      });
      tl.fromTo(q(".pre-plan > *"), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.07, ease: "expo.out" }, up + 1.3)
        .fromTo(q(".pre-go"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, up + 1.6);
    }, el);
    return () => context.revert();
  }, [reduce, day]);

  useGroundSound("tunnel", entered);
  useEffect(() => {
    if (entered) intro.current?.play();
  }, [entered]);

  const skip = () => {
    const tl = intro.current;
    if (!showing || !tl) return;
    tl.progress(1, true);
    setShowing(false);
  };
  const choose = (next: TacticId) => {
    if (next === tactic) return;
    sound.play("swap");
    haptic("selection");
    setTactic(next);
  };
  const start = () => {
    useMatchday.setState({ day: withTactic(day, tactic), outcome: null, tactic });
    go({ t: "replace", s: { id: "match" } });
  };

  return (
    <main ref={root} className="pre has-poster" data-showing={showing || undefined} onPointerDown={skip} style={posterColours(colours)}>
      <h1 className="sr-only">{`${teams[0].name} contre ${teams[1].name}`}</h1>
      {/* Reopened here on the first match, there is nothing under this screen: back leads to the team. */}
      <Poster day={day} onBack={() => go(useNav.getState().stack.length > 1 ? { t: "pop" } : { t: "tab", tab: "squad" })}>
        <b className="display">Division {division}</b>
        <span>Journée {round}</span>
      </Poster>

      <section className="pre-duels" aria-label="Les équipes, ligne par ligne">
        {lines.map((line) => <Duel key={line.label} line={line} />)}
      </section>

      <section className="pre-plan" aria-label="Tactique">
        {rival.style && (
          <p className="pre-habit">
            <CrestView crest={rival.crest!} size={24} />
            {HABIT[rival.style]}
          </p>
        )}
        <Tactics chosen={tactic} colours={colours[side === "home" ? 0 : 1]} onChoose={choose} />
        <div className="pre-effect">
          <motion.p key={tactic} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base }}>
            {TACTICS[tactic].effect}
          </motion.p>
        </div>
      </section>
      <div className="pre-go">
        <Button kind="primary" size="l" haptic="heavy" onPress={start}>Coup d’envoi</Button>
      </div>
      <CoachMark
        id="tactique"
        when={rookie && entered && !left && !showing}
        target={() => root.current?.querySelector(".pre-plan")}
        side="above"
      />
    </main>
  );
}

/** A line against the same line of the other side: its best player at each end, and the weight of each. */
function Duel({ line: { label, cards, values } }: { line: DuelLine }) {
  // The bars start from fifty: under it there is no line in the game.
  const share = (v: number) => Math.max(0.06, Math.min(1, (v - 50) / 50));
  return (
    <div className="duel">
      <Face card={cards[0]} side={0} />
      <div className="duel-text">
        <p className="duel-names">
          {cards.map((c, i) => <span key={i} className="display" data-long={c.short.length > 11 || undefined}>{c.short}</span>)}
        </p>
        <p className="duel-line">
          <b className="display" data-ahead={values[0] >= values[1] || undefined}>{values[0]}</b>
          <span className="label">{label}</span>
          <b className="display" data-ahead={values[1] >= values[0] || undefined}>{values[1]}</b>
        </p>
        <div className="duel-bar" aria-hidden="true">
          {values.map((v, i) => <span key={i} data-side={i}><i style={{ width: `${share(v) * 100}%` }} /></span>)}
        </div>
      </div>
      <Face card={cards[1]} side={1} />
    </div>
  );
}

function Face({ card, side }: { card: Card; side: 0 | 1 }) {
  return (
    <span className="duel-face" data-side={side}>
      <span className="duel-photo" data-bleed="">
        <img src={card.img} alt="" draggable={false} />
      </span>
      <span className="duel-note"><b className="display note-gold">{card.note}</b></span>
    </span>
  );
}

function Tactics({ chosen, colours, onChoose }: { chosen: TacticId; colours: SideColours; onChoose(t: TacticId): void }) {
  const box = useRef<HTMLDivElement>(null);
  // Arrows move the choice, as in any group of radio buttons.
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (ORDER.indexOf(chosen) + step + ORDER.length) % ORDER.length;
    onChoose(ORDER[next]!);
    (box.current!.children[next] as HTMLElement).focus();
  };
  return (
    <div ref={box} className="pre-tactics" role="radiogroup" aria-label="Tactique" onKeyDown={keys}>
      {ORDER.map((t) => <Tactic key={t} tactic={t} on={t === chosen} colours={colours} onChoose={() => onChoose(t)} />)}
    </div>
  );
}

function Tactic({ tactic, on, colours, onChoose }: { tactic: TacticId; on: boolean; colours: SideColours; onChoose(): void }) {
  const pressed = usePressed();
  return (
    <button type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className="pre-tactic" onClick={onChoose} {...pressed}>
      <TacticBoard tactic={tactic} colours={colours} />
      <span className="display">{TACTICS[tactic].label}</span>
      {on && <motion.i layoutId="tactique" className="pre-chosen" transition={spring.ui} />}
    </button>
  );
}
