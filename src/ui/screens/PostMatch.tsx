import gsap from "gsap";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { useBurst } from "../../fx/Particles";
import { sound } from "../../fx/sound";
import { Button } from "../components/Button";
import { CardView } from "../components/CardView";
import { Coins } from "../components/Coins";
import { usesReader } from "../match/assistive";
import type { SideColours } from "../match/colours";
import { outOfTen, Ratings } from "../match/foot/Ratings";
import { reportOf, type Report } from "../match/foot/report";
import { useGroundSound } from "../match/groundSound";
import { useMatchday, type Matchday, type Outcome } from "../match/matchday";
import { Poster, posterColours } from "../match/Poster";
import { posterFold, type Spread } from "../match/posterFold";
import { Table, type TableClub } from "../match/Table";
import { flyCoins } from "../pack/coinFlight";
import "../match/postmatch.css";

const BEATS = [["star", "Homme du match"], ["notes", "Notes"], ["table", "Classement"]] as const;
/** The board that closed the match (Slate.tsx), where the head comes from. */
const BOARD: Spread = { top: 0.612, lean: 0.224, gap: 0, clubs: [[0.2, 0.52], [0.8, 0.52]], scale: 1.25, plate: [0.36, 1.35] };
type Beat = (typeof BEATS)[number][0];

/** The best player stays this long, then the ratings come, unless the player has touched something. */
const STAR_MS = 4_200;
/** On the table: the clubs change places, then the money comes in, its counter turning as the first coins reach it. */
const MOVE_MS = 750;
const PAY_MS = 1_900;
const FIRST_COIN_MS = 420;

/** The result, once the match is over and counted. Nothing here writes into the save. */
export function PostMatch() {
  const go = useNav((s) => s.go);
  const [{ day, outcome }] = useState(() => useMatchday.getState());
  const nothing = !day || !outcome;
  useEffect(() => {
    if (nothing) go({ t: "tab", tab: "season" });
  }, [nothing, go]);
  // Read once: the next match is prepared from the season.
  useEffect(() => () => useMatchday.setState({ day: null, outcome: null }), []);
  return nothing ? null : <Review day={day} outcome={outcome} />;
}

/** The three pages of the end of a broadcast: the best player, everybody's rating, the table and the money. */
function Review({ day, outcome }: { day: Matchday; outcome: Outcome }) {
  const { setup, side, colours } = day;
  const { result, coins, before, after } = outcome;
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const root = useRef<HTMLElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const report = useMemo(() => reportOf(day, result), [day, result]);
  const balance = useGame((s) => s.save.coins);
  const season = useGame((s) => s.save.season);
  const [beat, setBeat] = useState<Beat>("star");
  const [touched, setTouched] = useState(false);
  const [folded, setFolded] = useState(reduce);
  const [moved, setMoved] = useState(false);
  const [paid, setPaid] = useState(false);

  const clubs = useMemo(() => {
    const us = side === "home" ? setup.home : setup.away;
    const all: Record<string, TableClub> = { user: { name: us.name, crest: us.crest! } };
    for (const c of season?.clubs ?? []) all[c.id] = { name: c.name, crest: c.crest };
    return all;
  }, [season, setup, side]);

  useGroundSound("stadium", entered);
  useEffect(() => {
    if (entered) sound.swell(report.word === "Victoire" ? 1.05 : 0.65, 1_400);
  }, [entered, report]);

  const opening = useRef<gsap.core.Timeline>(undefined);
  useLayoutEffect(() => {
    if (reduce) return;
    const context = gsap.context(() => {
      const tl = (opening.current = gsap.timeline({ paused: true }));
      const poster = posterFold(root.current!, BOARD);
      poster.spread();
      poster.fold(tl, 0.15);
      // The best player comes as the poster settles.
      tl.call(() => setFolded(true), undefined, 0.6);
    }, root);
    return () => context.revert();
  }, [reduce]);
  useEffect(() => {
    if (entered) opening.current?.play();
  }, [entered]);

  const show = useCallback((next: Beat) => {
    sound.play("swap", { volume: 0.6 });
    setBeat(next);
  }, []);
  useEffect(() => {
    if (!entered || !folded || touched || reduce || beat !== "star" || usesReader()) return;
    const next = window.setTimeout(() => show("notes"), STAR_MS);
    return () => window.clearTimeout(next);
  }, [entered, folded, touched, reduce, beat, show]);

  useEffect(() => {
    if (beat !== "table") return;
    const timers = [
      window.setTimeout(() => setMoved(true), MOVE_MS),
      window.setTimeout(() => {
        if (paid) return;
        const tag = root.current!.querySelector<HTMLElement>(".post-gain");
        const flight = reduce || !tag ? 0 : flyCoins(root.current!, [tag], counter.current!);
        timers.push(window.setTimeout(() => setPaid(true), flight && FIRST_COIN_MS));
      }, PAY_MS),
    ];
    return () => timers.forEach(window.clearTimeout);
    // `paid` is read, not waited for: turning true must not start it all over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, reduce]);

  const next = () => {
    const at = BEATS.findIndex(([id]) => id === beat);
    if (at < BEATS.length - 1) return show(BEATS[at + 1]![0]);
    go(useNav.getState().stack.length > 1 ? { t: "pop" } : { t: "tab", tab: "season" });
  };
  const [home, away] = result.score;

  return (
    <main ref={root} className="post has-poster" style={posterColours(colours)} onPointerDown={() => setTouched(true)}>
      <h1 className="sr-only">{`${report.word}. ${setup.home.name} ${home}, ${setup.away.name} ${away}`}</h1>
      <Poster day={day}>
        <span className="post-word display" aria-hidden="true">{report.word}</span>
        <b className="post-score display" aria-hidden="true">{home}<i>–</i>{away}</b>
      </Poster>

      <div className="post-tabs" role="tablist" aria-label="Le match en détail">
        {BEATS.map(([id, label]) => (
          <button
            key={id} type="button" role="tab" aria-selected={beat === id} className="post-tab"
            onClick={() => {
              if (beat === id) return;
              haptic("selection");
              show(id);
            }}
          >
            {label}
            {beat === id && <motion.i layoutId="page" className="post-tab-on" transition={spring.ui} />}
          </button>
        ))}
      </div>

      <div className="post-stage">
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={beat} className="post-page" data-page={beat} role="tabpanel" aria-label={BEATS.find(([id]) => id === beat)![1]}
            initial={{ opacity: beat === "star" ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: dur.fast }}
          >
            {beat === "star" && <Star star={report.star} colours={colours[report.star.side]} play={entered && folded} />}
            {beat === "notes" && (
              <Ratings teams={report.teams} names={[setup.home.name, setup.away.name]} star={{ id: report.star.card.id, side: report.star.side }} />
            )}
            {beat === "table" && (
              <>
                <Table rows={moved ? after : before} clubs={clubs} />
                <div className="post-money">
                  <b className="post-gain display">+{coins}</b>
                  <div ref={counter} className="post-balance"><Coins value={paid ? balance : balance - coins} /></div>
                </div>
              </>
            )}
          </motion.section>
        </AnimatePresence>
      </div>

      <div className="post-go">
        <Button kind="primary" size="l" onPress={next}>Continuer</Button>
      </div>
    </main>
  );
}

/** The best player's card falls on the colour of his club, like the best one of a pack; then his rating and his match. */
function Star({ star: { card, side, rating, did }, colours, play }: { star: Report["star"]; colours: SideColours; play: boolean }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const fall = useRef<gsap.core.Timeline>(undefined);
  const { canvasRef, burst } = useBurst({ density: 1.5 });

  useLayoutEffect(() => {
    if (reduce) return;
    const el = box.current!;
    const q = gsap.utils.selector(el);
    const out = side === 0 ? -1 : 1;
    const context = gsap.context(() => {
      fall.current = gsap.timeline({ paused: true })
        .fromTo(q(".star-slab"), { xPercent: out * 104 }, { xPercent: 0, duration: 0.42, ease: "expo.out" }, 0.1)
        .fromTo(q(".star-card"), { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.42)
        .fromTo(q(".star-card"), { scale: 1.9, rotation: out * 9, y: -70 }, { scale: 1, rotation: 0, y: 0, duration: 0.38, ease: "power3.in" }, 0.42)
        .call(() => {
          const at = q<HTMLElement>(".star-card")[0]!;
          burst(at.offsetLeft + at.offsetWidth / 2, at.offsetTop + at.offsetHeight * 0.6, { count: 46, colors: [colours.main, colours.trim, colours.ink], power: 0.62 });
          sound.play("reveal_impact", { volume: 0.9 });
          haptic("heavy");
        }, undefined, 0.8)
        .fromTo(q(".star-fall"), { y: 0 }, { y: 9, duration: 0.05, ease: "power2.out", yoyo: true, repeat: 1 }, 0.8)
        .fromTo(q(".star-text > *"), { x: -out * 46, opacity: 0 }, { x: 0, opacity: 1, duration: 0.42, stagger: 0.09, ease: "expo.out" }, 0.92);
    }, el);
    return () => context.revert();
  }, [reduce, side, colours, burst]);
  useEffect(() => {
    if (play) fall.current?.play();
  }, [play]);

  return (
    <div ref={box} className="star" data-side={side}>
      <i className="star-slab" style={{ background: colours.main }} aria-hidden="true" />
      <div className="star-fall">
        <div className="star-card"><CardView card={card} size="l" tilt flippable /></div>
        <p className="star-text">
          <b className="star-note display note-gold" data-long={rating >= 10 || undefined}>{outOfTen(rating)}</b>
          {did && did.split(", ").map((d) => <span key={d} className="display">{d}</span>)}
        </p>
      </div>
      <canvas ref={canvasRef} className="star-flakes" aria-hidden="true" />
    </div>
  );
}
