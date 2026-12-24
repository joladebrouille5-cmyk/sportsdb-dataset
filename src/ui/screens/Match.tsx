import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { useGame } from "../../core/store";
import { haptic } from "../../fx/haptics";
import { spring } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { FootMatch } from "../../match/sports/foot/sim";
import type { FootEvent, FootResult, LiveStats } from "../../match/sports/foot/types";
import { finishMatch } from "../../modes/finish";
import { progressed } from "../../modes/objectives";
import { Button } from "../components/Button";
import { ScoreBug, type BugSide } from "../components/ScoreBug";
import { readingTime, usesReader } from "../match/assistive";
import { DecisionSheet } from "../match/DecisionSheet";
import { Feed, type Highlight } from "../match/Feed";
import { Domination, playheadAt, type Mark } from "../match/foot/Domination";
import { highlightOf, MISSED } from "../match/foot/highlight";
import { courseOf } from "../match/foot/report";
import type { Told } from "../match/foot/script";
import { Tally } from "../match/foot/tally";
import { useGroundSound } from "../match/groundSound";
import { END_MS, interval, SEEN_MS, WAIT } from "../match/holds";
import { castOf, prepareMatchday, tableOf, tacticOf, useMatchday, type Matchday } from "../match/matchday";
import { clockFace, minuteLabel } from "../match/minutes";
import { Moment, type BigMoment } from "../match/Moment";
import { matchClock, PHASE_MS, playMatch, type MatchPlay, type MatchUi, type Speed } from "../match/player";
import { Question } from "../match/question";
import { Radar, type RadarHandle } from "../match/Radar";
import { Slate } from "../match/Slate";
import "../match/live.css";

/** Time nearly stops while the player decides: the game still breathes. */
const HUSH_PACE = 0.1;
const QUARTER = 15;

/** The match, live. Without a match prepared by the pre-match (the app was closed), it plays the next one of the season. */
export function Match() {
  const [day] = useState(() => {
    const { save, catalog } = useGame.getState();
    return useMatchday.getState().day ?? (catalog ? prepareMatchday(save, catalog) : "season");
  });
  const go = useNav((s) => s.go);
  useEffect(() => {
    if (typeof day === "string") go({ t: "tab", tab: day });
    else useMatchday.setState({ day, outcome: null });
  }, [day, go]);
  return typeof day === "string" ? null : <Live day={day} />;
}

function Live({ day }: { day: Matchday }) {
  const entered = useScreenEntered();
  const go = useNav((s) => s.go);
  const speed = useGame((s) => s.save.settings.speed);
  const { setup, side, colours } = day;
  const us = side === "home" ? 0 : 1;
  const cast = useMemo(() => castOf(day), [day]);
  const clock = useMemo(() => matchClock(), []);
  const radar = useRef<RadarHandle>(null);
  const play = useRef<MatchPlay<FootResult> | null>(null);
  const time = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const tally = useMemo(() => new Tally(), []);

  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [stats, setStats] = useState<LiveStats>({ possession: [50, 50], shots: [0, 0], onTarget: [0, 0] });
  /** Who was on top, quarter by quarter; the last figure is the one under way. */
  const [quarters, setQuarters] = useState<number[]>([0]);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [item, setItem] = useState<Highlight | null>(null);
  const [moment, setMoment] = useState<BigMoment | null>(null);
  const [slate, setSlate] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [said, setSaid] = useState("");
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);

  /** What the band shows once the big moment is over. */
  const after = useRef<Highlight | null>(null);
  const live = useRef({ score, count: 0, speed, crowd: 1, over: false });
  live.current.speed = speed;

  const sides = useMemo(() => {
    const bug = (i: 0 | 1): BugSide => {
      const team = i ? setup.away : setup.home;
      return { short: team.short, name: team.name, crest: team.crest!, colours: colours[i] };
    };
    return [bug(0), bug(1)] as const;
  }, [day]);
  const crests = useMemo(() => [sides[0].crest, sides[1].crest] as [typeof sides[0]["crest"], typeof sides[0]["crest"]], [sides]);
  const boards = useMemo(() => [`Division ${day.division}`, "FC Omnisport", `Journée ${day.round}`], [day]);

  /** The crowd is the home club's: it pushes when its team is on top. `level` is told against that. */
  const crowd = useCallback((level: number, ms: number) => sound.swell(level * live.current.crowd, ms), []);

  const onCue = useCallback((event: Told): number | void => {
    const st = live.current;
    if (st.over) return;
    tally.see(event);
    if (event.t === "phase") {
      st.crowd = 0.92 + 0.22 * event.momentum;
      crowd(1, 1_600);
      return;
    }
    const line = highlightOf(event, cast)!;
    const shown: Highlight = { ...line, key: `e${++st.count}` };
    const team = "side" in event ? (event.side === "home" ? 0 : 1) : null;
    const ours = team === us;
    if (event.t === "goal") {
      st.score = team === 0 ? [st.score[0] + 1, st.score[1]] : [st.score[0], st.score[1] + 1];
      setScore(st.score);
      setMarks((m) => [...m, { key: shown.key, side: team!, min: event.min, kind: "but" }]);
    }
    const [a, b] = st.score;
    setSaid(`${minuteLabel(event.min)} ${line.label}. ${event.t === "goal" ? `${sides[0].name} ${a}, ${sides[1].name} ${b}. ` : ""}${event.text}`);

    /** The whole picture for it; the band tells it afterwards. */
    const big = (kind: BigMoment["kind"], word: string): number => {
      after.current = shown;
      const ms = WAIT[kind][st.speed];
      const own = event.t === "goal" && event.kind === "csc";
      const assist = event.t === "goal" && event.assist ? cast.get(event.assist) : null;
      setMoment({
        key: shown.key, kind, word, min: event.min, label: line.label, ms, colours: colours[team!], crest: crests[team!],
        card: own ? null : line.card, note: own ? line.card!.short : assist ? `sur une passe de ${assist.short}` : null,
      });
      return ms;
    };

    switch (event.t) {
      case "goal":
        if (ours) {
          sound.play("goal_roar");
          crowd(1.6, 90);
          haptic("heavy");
          window.setTimeout(() => haptic("success"), 260);
          window.setTimeout(() => crowd(1.12, 2_600), 3_000);
          return big("for", "BUT");
        }
        sound.play("reveal_impact", { volume: 0.55, rate: 0.6 });
        crowd(0.16, 80);
        haptic("warning");
        window.setTimeout(() => crowd(0.8, 2_800), 1_900);
        return big("against", "");
      case "chance":
        sound.play("chance_ooh", { volume: ours ? 1 : 0.7 });
        crowd(1.35, 120);
        window.setTimeout(() => crowd(1, 2_000), 900);
        haptic(ours ? "medium" : "light");
        if (event.penalty) return big("missed", MISSED[event.outcome]);
        break;
      case "card":
        sound.play("whistle", { volume: 0.7 });
        haptic("light");
        if (event.color === "rouge") setMarks((m) => [...m, { key: shown.key, side: team!, min: event.min, kind: "rouge" }]);
        break;
      case "injury":
        sound.play("whistle", { volume: 0.5 });
        break;
      case "sub":
      case "plan":
        sound.play("swap", { volume: 0.5 });
        break;
      case "whistle":
        if (event.kind !== "end") sound.play("whistle");
        haptic("light");
        if (event.kind !== "start") return;
    }
    setItem(shown);
  }, [cast, colours, crests, crowd, sides, tally, us]);

  const onSpot = useCallback((team: 0 | 1, taker: string | null, min: number) => {
    const st = live.current;
    if (st.over) return;
    const card = (taker && cast.get(taker)) || null;
    const keeper = (team === 0 ? setup.away : setup.home).xi[0]!;
    sound.play("whistle");
    crowd(0.34, 500);
    haptic("medium");
    setItem({ key: `e${++st.count}`, side: team, min, label: "Penalty", text: `Face à ${keeper.short}. Le stade retient son souffle.`, card });
    setSaid(`Penalty pour ${sides[team].name}.`);
  }, [cast, crowd, setup, sides]);

  const onCut = useCallback(() => {
    if (live.current.over) return;
    if (after.current) setItem(after.current);
    after.current = null;
    setMoment((m) => m && { ...m, cut: true });
  }, []);

  const face = useRef("");
  /** The figures on view, not to write the same ones again. */
  const told = useRef("");
  const onMinute = useCallback((now: number) => {
    if (live.current.over) return;
    playheadAt(line.current, now);
    const figures = tally.at(now);
    const words = JSON.stringify(figures);
    if (words !== told.current) {
      told.current = words;
      setStats(figures.stats);
      setQuarters(figures.quarters);
    }
    const { time: text, added } = clockFace(now);
    const next = added ? `${text} +${added}` : text;
    if (next === face.current) return;
    face.current = next;
    if (time.current) time.current.textContent = next;
  }, [tally]);

  useGroundSound("stadium", entered);

  // --- The match itself, from the first whistle to the last ---
  useEffect(() => {
    if (!entered) return;
    let gone = false;
    let from = 0;
    /** The screen has been left, or the result asked for at once: nothing that waited has anything left to show. */
    const closed = () => gone || live.current.over;

    const engine = new FootMatch(setup);
    const ui: MatchUi<FootEvent> = {
      async onEvents(events, phaseMs) {
        if (gone) return;
        const ms = phaseMs * live.current.speed;
        const to = Math.max(events.at(-1)?.min ?? 0, Math.round(from + (ms / PHASE_MS) * QUARTER));
        tally.open({ events, from, to, engine: engine.stats() });
        const orders = { events, from, to, ms, speed: live.current.speed };
        from = to;
        radar.current?.pace(live.current.speed);
        await radar.current?.play(orders);
        if (!events.some((e) => e.t === "whistle" && e.kind === "half")) return;
        await interval(clock, closed, () => {
          setSlate("Mi-temps");
          setItem(null);
          crowd(0.6, 1_200);
        }, () => {
          radar.current?.line();
          setSlate(null);
          setItem({ key: `e${++live.current.count}`, side: null, min: 46, label: "Reprise", text: "C’est reparti pour quarante-cinq minutes.", card: null });
        });
      },
      onDecision(d, left) {
        if (gone) return Promise.resolve(null);
        radar.current?.pace(HUSH_PACE);
        crowd(0.3, 500);
        sound.play("riser", { volume: 0.35 });
        haptic("medium");
        const asked = new Question(d, left);
        setQuestion(asked);
        // A voice reads the sheet first: the ten seconds wait for it.
        let reading = 0;
        if (usesReader()) {
          clock.pause("reading");
          reading = window.setTimeout(() => clock.resume("reading"), readingTime(d.title, ...d.options.flatMap((o) => [o.label, o.effect])));
        }
        void asked.answer.then(() => {
          window.clearTimeout(reading);
          clock.resume("reading");
          crowd(1, 900);
          // The match has its answer; the sheet shows it a moment longer, unless the next one is already there.
          window.setTimeout(() => setQuestion((now) => (now === asked ? null : now)), SEEN_MS);
        });
        return asked.answer;
      },
    };

    const run = playMatch(engine, ui, { speed: live.current.speed, clock });
    play.current = run;
    void run.done.then((result) => {
      if (gone) return;
      // The picture goes on behind the board: the clock and the line stop here, on the whole match.
      onMinute(result.events.at(-1)!.min);
      live.current.over = true;
      radar.current?.pace(HUSH_PACE);
      const course = courseOf(result.events);
      setQuarters(course.quarters);
      setMarks((seen) => (seen.length === course.marks.length ? seen : course.marks));
      setOver(true);
      // Counted and written at the whistle: closing the app from here on loses nothing, and counts nothing twice.
      const { save, catalog, update, flush } = useGame.getState();
      const before = tableOf(save);
      const { save: next, coins } = finishMatch(
        save, { round: day.round, result, side, tactic: tacticOf(day), chemistry: setup[side].chem.total }, catalog!, Date.now(),
      );
      update(() => next);
      void flush();
      const objectives = progressed(save.objectives, next.objectives);
      useMatchday.setState({ outcome: { result, coins, before, after: tableOf(next), objectives } });

      setMoment(null);
      setQuestion(null);
      setItem(null);
      setScore(result.score);
      setStats(result.stats);
      setSlate("Terminé");
      setSaid(`Coup de sifflet final. ${sides[0].name} ${result.score[0]}, ${sides[1].name} ${result.score[1]}.`);
      sound.play("whistle_end");
      crowd(result.score[us] > result.score[1 - us]! ? 1.5 : 0.7, 400);
      haptic("medium");
      window.setTimeout(() => {
        if (!gone) go({ t: "replace", s: { id: "postmatch" } });
      }, END_MS);
    });
    return () => {
      gone = true;
    };
  }, [entered]);

  // The app out of sight: the match waits, the ten seconds of a decision too.
  useEffect(() => {
    const turn = () => {
      const hidden = document.visibilityState === "hidden";
      setPaused(hidden);
      if (hidden) clock.pause("hidden");
      else clock.resume("hidden");
    };
    document.addEventListener("visibilitychange", turn);
    return () => document.removeEventListener("visibilitychange", turn);
  }, [clock]);

  const choose = (next: Speed) => {
    if (next === speed) return;
    sound.play("tap");
    haptic("selection");
    useGame.getState().update((s) => ({ ...s, settings: { ...s.settings, speed: next } }));
    play.current?.setSpeed(next);
    if (!question) radar.current?.pace(next);
  };

  return (
    <main className="live" data-step={question ? "décision" : moment ? "but" : slate ? "panneau" : "jeu"}>
      <h1 className="sr-only">{`${sides[0].name} contre ${sides[1].name}`}</h1>
      <p className="sr-only" aria-live="polite">{said}</p>
      <div className="live-stage">
        <div className="live-picture">
          <Radar ref={radar} day={day} boards={boards} paused={paused} onCue={onCue} onSpot={onSpot} onCut={onCut} onMinute={onMinute} />
        </div>
        <Feed item={(moment && !moment.cut) || question ? null : item} crests={crests} colours={colours} />
        <div className="live-over" style={{ pointerEvents: "none" }}>
          {moment && <Moment key={moment.key} moment={moment} onDone={() => { onCut(); setMoment(null); }} />}
          <AnimatePresence>
            {slate && <Slate key={slate} word={slate} home={sides[0]} away={sides[1]} score={score} />}
          </AnimatePresence>
        </div>
        <div className="live-bug">
          <ScoreBug home={sides[0]} away={sides[1]} score={score} clock={time} />
        </div>
      </div>
      <Domination quarters={quarters} marks={marks} stats={stats} colours={colours} line={line} />
      <div className="live-controls">
        <div className="live-speed" role="group" aria-label="Vitesse">
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" className="display" aria-pressed={speed === n} onClick={() => choose(n)}>
              {speed === n && <motion.i layoutId="vitesse" className="live-speed-on" transition={spring.ui} />}
              <span>×{n}</span>
            </button>
          ))}
        </div>
        <Button kind="secondary" disabled={over} onPress={() => { if (!over) play.current?.finishNow(); }}>Résultat direct</Button>
      </div>
      <AnimatePresence>
        {question && <DecisionSheet key={`${question.decision.min}:${question.decision.id}`} question={question} cast={cast} />}
      </AnimatePresence>
    </main>
  );
}
