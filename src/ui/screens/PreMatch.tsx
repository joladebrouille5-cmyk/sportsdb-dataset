import gsap from "gsap";
import { motion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import type { Card } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { TACTICS } from "../../match/sports/foot/tactics";
import type { TacticId } from "../../match/sports/foot/types";
import { startNextSeason } from "../../modes/season";
import { Button, usePressed } from "../components/Button";
import { CrestView } from "../components/CrestView";
import type { SideColours } from "../match/colours";
import { duelOf, HABIT, type DuelLine } from "../match/foot/duel";
import { TacticBoard } from "../match/foot/TacticBoard";
import { prepareMatchday, tacticOf, useMatchday, withTactic, type Matchday } from "../match/matchday";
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

const ORDER = ["pressing", "equilibre", "contre"] as const satisfies readonly TacticId[];

/**
 * The two clubs fill the screen, each in its colours, on either side of a slice of the stadium; then they go up and
 * leave the screen to the players, line against line, and to the coach. A tap goes straight to the end.
 */
function Presentation({ day }: { day: Matchday }) {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const intro = useRef<gsap.core.Timeline>(undefined);
  /** Until the presentation is over a tap only ends it: what it would press is not on view yet. */
  const [showing, setShowing] = useState(!reduce);
  const [tactic, setTactic] = useState<TacticId>(() => {
    const last = useMatchday.getState().day;
    return last ? tacticOf(last) : "equilibre";
  });
  const { setup, side, colours, ground, division, round } = day;
  const rival = side === "home" ? setup.away : setup.home;
  const teams = [setup.home, setup.away] as const;
  const lines = useMemo(() => duelOf(day), [day]);

  useLayoutEffect(() => {
    if (reduce) return;
    const el = root.current!;
    const q = gsap.utils.selector(el);
    const [w, h] = [el.clientWidth, el.clientHeight];
    const head = q<HTMLElement>(".pre-head")[0]!.offsetHeight;
    // The slabs, over the whole screen then over the header: the slice of stadium between them leans the same way.
    const slab = (i: number, tall: number, from: number, lean: number, gap: number) => {
      const [top, foot] = [w * from, w * (from - lean)];
      return i === 0
        ? `polygon(0px 0px, ${top}px 0px, ${foot}px ${tall}px, 0px ${tall}px)`
        : `polygon(${top + w * gap}px 0px, ${w}px 0px, ${w}px ${tall}px, ${foot + w * gap}px ${tall}px)`;
    };
    const context = gsap.context(() => {
      const tl = (intro.current = gsap.timeline({ paused: true, onComplete: () => setShowing(false) }));
      const say = (name: Parameters<typeof sound.play>[0], volume: number, rate = 1) => () => sound.play(name, { volume, rate });
      const up = 1.5;
      q<HTMLElement>(".pre-slab").forEach((s, i) => {
        tl.fromTo(s, { xPercent: i ? 104 : -104 }, { xPercent: 0, duration: 0.46, ease: "expo.out" }, 0.05)
          .fromTo(s, { clipPath: slab(i, h, 0.6, 0.28, 0.08) }, { clipPath: slab(i, head, 0.4, 0.08, 0.28), duration: 0.62, ease: "expo.inOut" }, up);
      });
      const [photo] = q<HTMLElement>(".pre-ground");
      tl.fromTo(photo!, { clipPath: "inset(0px 0px 0px 0px)" }, { clipPath: `inset(0px 0px ${photo!.offsetHeight - head}px 0px)`, duration: 0.62, ease: "expo.inOut" }, up);
      q<HTMLElement>(".pre-club").forEach((c, i) => {
        const at = c.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const x = w * (i ? 0.73 : 0.27) - (at.left - box.left + at.width / 2);
        const y = h * (i ? 0.71 : 0.26) - (at.top - box.top + at.height / 2);
        tl.fromTo(c, { x, y, scale: 1.2, opacity: 0 }, { scale: 1.62, opacity: 1, duration: 0.44, ease: "back.out(1.8)" }, 0.24 + i * 0.1)
          .to(c, { x: 0, y: 0, scale: 1, duration: 0.62, ease: "expo.inOut" }, up);
      });
      const when = q<HTMLElement>(".pre-when")[0]!;
      tl.call(say("reveal_impact", 0.7), undefined, 0.2)
        .fromTo(when, { y: h * 0.49 - when.offsetTop - when.offsetHeight / 2, scale: 1.3, opacity: 0 }, { opacity: 1, duration: 0.24 }, 0.55)
        .to(when, { y: 0, scale: 1, duration: 0.62, ease: "expo.inOut" }, up)
        .call(say("swap", 0.7), undefined, up + 0.1)
        .fromTo(q(".pre-back"), { opacity: 0 }, { opacity: 1, duration: 0.3 }, up + 0.5);
      q<HTMLElement>(".duel").forEach((row, i) => {
        const r = gsap.utils.selector(row);
        const at = up + 0.46 + i * 0.26;
        tl.fromTo(row, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.01 }, at)
          .fromTo(r('.duel-face[data-side="0"]'), { xPercent: -120 }, { xPercent: 0, duration: 0.5, ease: "expo.out" }, at)
          .fromTo(r('.duel-face[data-side="1"]'), { xPercent: 120 }, { xPercent: 0, duration: 0.5, ease: "expo.out" }, at)
          .fromTo(r(".duel-bar i"), { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: "expo.out" }, at + 0.16)
          .call(say("swap", 0.4, 1 + i * 0.12), undefined, at);
      });
      tl.fromTo(q(".pre-plan > *, .pre-go"), { y: 26, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.42, stagger: 0.07, ease: "expo.out" }, up + 1.3);
      // Back to the stylesheet, which holds the same places at any size.
      tl.set(q(".pre-ground, .pre-slab, .pre-club, .pre-when"), { clearProps: "all" });
    }, el);
    return () => context.revert();
  }, [reduce, day]);

  useEffect(() => {
    if (!entered) return;
    sound.ambience("tunnel", 700);
    intro.current?.play();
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
    useMatchday.setState({ day: withTactic(day, tactic), outcome: null });
    go({ t: "replace", s: { id: "match" } });
  };

  return (
    <main ref={root} className="pre" data-showing={showing || undefined} onPointerDown={skip} style={clubVars(colours)}>
      <h1 className="sr-only">{`${teams[0].name} contre ${teams[1].name}`}</h1>
      <div className="pre-ground" data-flip={ground.flip || undefined} data-bleed="" aria-hidden="true">
        <img src={ground.src} alt="" draggable={false} />
      </div>
      <i className="pre-slab" data-side="0" aria-hidden="true" />
      <i className="pre-slab" data-side="1" aria-hidden="true" />
      <header className="pre-head">
        {teams.map((team, i) => (
          <div key={i} className="pre-club" data-side={i}>
            <CrestView crest={team.crest!} size={108} />
            <b className="display" aria-hidden="true">{team.name}</b>
          </div>
        ))}
        <p className="pre-when">
          <b className="display">Division {division}</b>
          <span>Journée {round}</span>
        </p>
        <Back onPress={() => go({ t: "pop" })} />
      </header>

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
    </main>
  );
}

const clubVars = ([home, away]: [SideColours, SideColours]) =>
  ({
    "--home": home.main, "--home-ink": home.ink, "--home-trim": home.trim,
    "--away": away.main, "--away-ink": away.ink, "--away-trim": away.trim,
  }) as CSSProperties;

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

function Back({ onPress }: { onPress(): void }) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="pre-back"
      aria-label="Retour"
      onClick={() => {
        sound.play("back");
        haptic("selection");
        onPress();
      }}
      {...pressed}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M14.5 4.5 7 12l7.5 7.5" /></svg>
    </button>
  );
}
