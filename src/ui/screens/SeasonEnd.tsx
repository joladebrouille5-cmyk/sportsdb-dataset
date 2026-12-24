import gsap from "gsap";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import type { ClubProfile } from "../../club/crest";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { LightRays } from "../../fx/LightRays";
import { useReducedMotion } from "../../fx/motion";
import { useBurst } from "../../fx/Particles";
import { sound } from "../../fx/sound";
import { seasonOutcome, standings, startNextSeason, type SeasonState } from "../../modes/season";
import { haptic } from "../../fx/haptics";
import { Button } from "../components/Button";
import { CrestView } from "../components/CrestView";
import { clubColours } from "../match/colours";
import { groundOf } from "../match/grounds";
import { Table, type TableClub } from "../match/Table";
import { flyCoins } from "../pack/coinFlight";
import { ceremony } from "../season/ceremonies";
import { DivisionBadge } from "../season/DivisionBadge";
import { Cup } from "../season/Cup";
import { Ordinal } from "../season/Ordinal";
import { Rewards } from "../season/Rewards";
import { Record, Stairs } from "../season/Story";
import { closingLine, verdictOf, zonesOf, type Verdict } from "../season/seasonView";
import { useNaturalLimit } from "./naturalLimit";
import "./season-end.css";

const WORDS: Record<Verdict, string> = { title: "Champion", up: "Montée", stay: "Maintien", down: "Relégation" };
/** The coins leave this long after the season is closed; the counter turns as the first one lands. */
const FIRST_COIN_MS = 420;
/** The button to the next season comes in this long after the ceremony (season-end.css); before, it takes no tap. */
const SEEN_MS = 950;
/** Then the new season is shown. */
const LEAVE_MS = 1_100;

/** The end of a season: the ceremony of the verdict, the final table, the rewards, and the way to the next season. */
export function SeasonEnd() {
  const go = useNav((s) => s.go);
  // Read once: closing the season replaces it in the save while this screen is still on view.
  const [{ season, club, catalog, createdAt }] = useState(() => {
    const { save, catalog } = useGame.getState();
    return { season: save.season, club: save.club, catalog, createdAt: save.createdAt };
  });
  const nothing = !season?.done || !club || !catalog;
  useEffect(() => {
    if (nothing) go({ t: "tab", tab: "season" });
  }, [nothing, go]);
  return nothing ? null : <Ceremony season={season} club={club} catalog={catalog} createdAt={createdAt} />;
}

function Ceremony({ season, club, catalog, createdAt }: { season: SeasonState; club: ClubProfile; catalog: Catalog; createdAt: number }) {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const coinsNow = useGame((s) => s.save.coins);
  const root = useRef<HTMLElement>(null);
  const counter = useRef<HTMLDivElement>(null);
  const [{ outcome, rows, clubs }] = useState(() => {
    const clubs: Record<string, TableClub> = { user: { name: club.name, crest: club.crest } };
    for (const c of season.clubs) clubs[c.id] = { name: c.name, crest: c.crest };
    return { outcome: seasonOutcome(season), rows: standings(season), clubs };
  });
  const kind = verdictOf(season.division, outcome);
  const division = season.division - outcome.move;
  const [over, setOver] = useState(reduce);
  /** « Saison suivante » can be pressed: it has been seen coming in. */
  const [ready, setReady] = useState(reduce);
  const limit = useNaturalLimit();
  /** Once the season is closed: the coins are in the save, the counter shows them as they land. */
  const [closing, setClosing] = useState<"no" | "flying" | "landed">("no");
  const { canvasRef, burst } = useBurst({ density: 1.25, life: kind === "title" ? 1.5 : 1 });
  const show = useRef<gsap.core.Timeline>(undefined);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  const done = useCallback(() => setOver(true), []);

  useLayoutEffect(() => {
    if (reduce) return;
    const el = root.current!;
    const colors = () => ["--gold-1", "--gold-2", "--gold-3"].map((v) => getComputedStyle(el).getPropertyValue(v).trim());
    const context = gsap.context(() => {
      show.current = ceremony(kind, {
        root: el,
        done,
        burst: (x, y, count, power) => burst(el.clientWidth * x, el.clientHeight * y, { count, power, colors: colors() }),
      });
    }, el);
    return () => context.revert();
  }, [reduce, kind, burst, done]);

  useEffect(() => {
    if (!entered) return;
    sound.ambience("stadium", 900);
    sound.swell(kind === "down" ? 0.5 : kind === "stay" ? 0.8 : 1.3, 1_200);
    // With motion reduced there is no ceremony to carry its sounds: one says how the season ends.
    if (reduce) sound.play(kind === "title" || kind === "up" ? "levelup" : "whistle_end");
    show.current?.play();
    return () => sound.ambience(null, 900);
  }, [entered, kind, reduce]);

  // A tap goes to the end of the ceremony.
  const skip = () => {
    if (over) return;
    sound.play("swap", { volume: 0.7 });
    haptic("light");
    show.current?.progress(1, true);
    setOver(true);
  };

  useEffect(() => {
    if (!over || ready) return;
    const seen = window.setTimeout(() => setReady(true), SEEN_MS);
    return () => window.clearTimeout(seen);
  }, [over, ready]);

  const next = () => {
    if (!ready || closing !== "no") return;
    useGame.getState().update((s) => startNextSeason(s, catalog, Date.now()));
    setClosing("flying");
    const tag = root.current!.querySelector<HTMLElement>(".end-gain")!;
    const flight = reduce ? 0 : flyCoins(root.current!, [tag], counter.current!);
    timers.current.push(
      window.setTimeout(() => setClosing("landed"), flight && FIRST_COIN_MS),
      window.setTimeout(() => go({ t: "tab", tab: "season" }), flight + LEAVE_MS),
    );
  };
  // Closed, the save holds the coins; until they land the counter shows the balance without them.
  const balance = closing === "flying" ? coinsNow - outcome.coins : coinsNow;
  const colours = clubColours(club.crest);
  const ground = groundOf(createdAt);

  return (
    <main
      ref={root} className="end" data-kind={kind} data-over={over || undefined} data-still={reduce || undefined} data-ready={ready || undefined} data-closing={closing !== "no" || undefined}
      style={{ "--club": colours.main, "--club-ink": colours.ink, "--club-trim": colours.trim } as CSSProperties}
      onPointerDown={skip}
    >
      <header className="end-head">
        <div className="end-ground" data-flip={ground.flip || undefined} data-bleed="" style={limit.style} aria-hidden="true">
          <img src={ground.src} alt="" draggable={false} onLoad={limit.onLoad} />
        </div>
        {kind === "title" && !reduce && <LightRays className="end-rays" tint="#fff3cf" intensity={0.9} fade={0.5} />}
        {(kind === "up" || kind === "title") && (
          // What slides in from outside the screen, in a box that holds no words.
          <div className="end-colours" data-bleed="" aria-hidden="true">
            {[0, 1].map((i) => <i key={i} className={kind === "up" ? "end-half" : "end-banner"} data-side={i} />)}
          </div>
        )}
        <Record row={rows.find((r) => r.club === "user")!} />
        {kind === "title" ? (
          <Cup season={season.number} colours={colours} />
        ) : (
          <Stairs from={season.division} to={division} crest={club.crest} />
        )}
        <div className="end-group">
          <div className="end-crest">
            <CrestView crest={club.crest} size={76} label="Blason du club" />
          </div>
          <h1 className="end-word display">{WORDS[kind]}</h1>
          {kind === "stay" && <i className="end-rule" aria-hidden="true" />}
          <div className="end-under">
            <p className="end-rank">
              <span className="end-badges">
                <DivisionBadge division={season.division} size={26} />
                {outcome.move !== 0 && (
                  <>
                    <svg viewBox="0 0 12 10" width="12" height="10" aria-hidden="true">
                      <path d={outcome.move > 0 ? "M0 10h12L6 0z" : "M0 0h12L6 10z"} />
                    </svg>
                    <DivisionBadge division={division} size={34} />
                  </>
                )}
              </span>
              <b className="display"><Ordinal rank={outcome.rank} /> de Division {season.division}</b>
            </p>
            <p className="end-line">{closingLine(kind, season.division)}</p>
          </div>
        </div>
        {kind === "up" && (
          <div className="end-stamp" aria-hidden="true">
            <span className="display">Division</span>
            <b className="display end-stamp-old">{season.division}</b>
            <b className="display end-stamp-new">{division}</b>
          </div>
        )}
      </header>

      <div className="end-table">
        <Table rows={rows} clubs={clubs} form zones={zonesOf(season.division)} />
      </div>
      <Rewards ref={counter} coins={outcome.coins} pack={outcome.pack} balance={balance} />
      <div className="end-go">
        <Button kind="primary" size="l" onPress={next}>Saison suivante</Button>
      </div>
      <canvas ref={canvasRef} className="end-flakes" aria-hidden="true" />
    </main>
  );
}
