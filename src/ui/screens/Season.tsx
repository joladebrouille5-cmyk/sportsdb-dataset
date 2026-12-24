import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { playAction } from "../../club/hub";
import { isComplete } from "../../club/squad";
import { useGame } from "../../core/store";
import type { Catalog } from "../../data/catalog";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { startNextSeason, userFixture, type SeasonState } from "../../modes/season";
import { Button } from "../components/Button";
import { TopBar } from "../components/TopBar";
import { matchColours } from "../match/colours";
import { groundOf } from "../match/grounds";
import { Table, type TableClub } from "../match/Table";
import { Ladder } from "../season/Ladder";
import { NextMatch } from "../season/NextMatch";
import { Rounds } from "../season/Rounds";
import { SeasonHead } from "../season/SeasonHead";
import { standingsAfter, zonesOf } from "../season/seasonView";
import { useArrival } from "./squadArrival";
import "./season.css";

/** The rounds of each season that the table has already shown: after a match, its rows move from there. */
const tableSeen = new Map<string, number>();
/** The seasons whose end has been put on screen once: going back from it does not bring it up again. */
const endShown = new Set<string>();
/**
 * The table stays as it was this long, then the clubs change places; at the end of a season the ceremony follows. By then
 * every row has arrived (season.css: the last one starts at 600 ms and takes `--dur-slow`).
 */
const MOVE_MS = 1_300;
const END_MS = 2_600;

/** The season of the club: the next match, the table, the rounds. The first one is drawn here, once the team is whole. */
export function Season() {
  const catalog = useGame((s) => s.catalog);
  const club = useGame((s) => s.save.club);
  const season = useGame((s) => s.save.season);
  const squad = useGame((s) => s.save.squads.foot);
  const ready = Boolean(catalog && club && !season && isComplete(squad));
  useLayoutEffect(() => {
    if (ready) useGame.getState().update((s) => startNextSeason(s, catalog!, Date.now()));
  }, [ready, catalog]);
  if (!catalog || !club) return <TopBar title="Saison" />;
  if (!season) return ready ? null : <Waiting />;
  return <Running season={season} catalog={catalog} />;
}

/** Before the first season: the ladder to climb, and the way to the team. */
function Waiting() {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const squad = useGame((s) => s.save.squads.foot);
  const division = useGame((s) => s.save.division);
  const complete = () => {
    const action = playAction(squad);
    if (action.label !== "Jouer") useArrival.setState({ slot: action.slot });
    go({ t: "tab", tab: "squad" });
  };
  return (
    <main className="season season-waiting" data-arrival={reduce ? "done" : entered ? "in" : "waiting"}>
      <header className="season-wait-head">
        <h1 className="display">Division {division}</h1>
        <p>Il faut onze titulaires pour ouvrir la saison.</p>
      </header>
      <Ladder division={division} />
      <Button kind="primary" size="l" onPress={complete}>Compléter l’équipe</Button>
    </main>
  );
}

function Running({ season, catalog }: { season: SeasonState; catalog: Catalog }) {
  const go = useNav((s) => s.go);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const club = useGame((s) => s.save.club)!;
  const createdAt = useGame((s) => s.save.createdAt);
  const squad = useGame((s) => s.save.squads.foot);
  const key = `${createdAt}:${season.number}`;
  const played = season.done ? season.round : season.round - 1;
  const [shown, setShown] = useState(() => (reduce ? played : Math.min(played, tableSeen.get(key) ?? Math.max(0, played - 1))));
  const rows = useMemo(() => standingsAfter(season, shown), [season, shown]);
  const clubs = useMemo(() => {
    const all: Record<string, TableClub> = { user: { name: club.name, crest: club.crest } };
    for (const c of season.clubs) all[c.id] = { name: c.name, crest: c.crest };
    return all;
  }, [season, club]);
  const fixture = userFixture(season);
  /**
   * The arrival plays once, then its styles are taken away: React puts a row that changes place back into the page, which
   * would play a CSS animation again.
   */
  const [landed, setLanded] = useState(false);
  // The next match, which never moves, keeps its own (`data-arrived`).
  const arrival = reduce || landed ? "done" : entered ? "in" : "waiting";

  useEffect(() => {
    if (!entered) return;
    sound.play("swap", { volume: 0.6 });
    const card = window.setTimeout(() => sound.play("card_flip", { volume: 0.5 }), 480);
    const move = window.setTimeout(() => {
      setLanded(true);
      tableSeen.set(key, played);
      if (shown !== played) sound.play("swap", { volume: 0.5, rate: 1.15 });
      setShown(played);
    }, MOVE_MS);
    return () => {
      window.clearTimeout(card);
      window.clearTimeout(move);
    };
    // `shown` is where the table starts from, read once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entered, key, played]);

  // The last round played: the table settles, then the ceremony comes over it.
  useEffect(() => {
    if (!entered || !season.done || endShown.has(key)) return;
    const end = window.setTimeout(() => {
      // Seen by hand in the meantime.
      if (endShown.has(key)) return;
      endShown.add(key);
      go({ t: "push", s: { id: "seasonEnd" } });
    }, END_MS);
    return () => window.clearTimeout(end);
  }, [entered, season.done, key, go]);

  const seeEnd = () => {
    endShown.add(key);
    go({ t: "push", s: { id: "seasonEnd" } });
  };

  return (
    <main className="season" data-arrived={entered || undefined} data-arrival={arrival} data-still={reduce || undefined}>
      <div className="season-scroll">
        <SeasonHead season={season} />
        {fixture ? (
          <Upcoming season={season} catalog={catalog} round={fixture.round} home={fixture.home === "user"} rival={fixture.home === "user" ? fixture.away : fixture.home}>
            <Play squad={squad} round={fixture.round} />
          </Upcoming>
        ) : (
          <div className="season-over">
            <p className="display">Saison terminée</p>
            <Button kind="primary" size="l" onPress={seeEnd}>Voir le bilan</Button>
          </div>
        )}
        <div className="season-table">
          <Table rows={rows} clubs={clubs} form zones={zonesOf(season.division)} />
        </div>
        <Rounds season={season} clubs={clubs} />
      </div>
    </main>
  );
}

/** The next rival, read from the season: its colours and the ground as the match will show them. */
function Upcoming({ season, catalog, round, home, rival: id, children }: {
  season: SeasonState; catalog: Catalog; round: number; home: boolean; rival: string; children: ReactNode;
}) {
  const club = useGame((s) => s.save.club)!;
  const createdAt = useGame((s) => s.save.createdAt);
  const rival = season.clubs.find((c) => c.id === id)!;
  const star = useMemo(
    () => rival.squad.xi.flatMap((card) => catalog.byId.get(card!) ?? []).sort((a, b) => b.note - a.note)[0] ?? null,
    [rival, catalog],
  );
  const colours = home ? matchColours(club.crest, rival.crest)[1] : matchColours(rival.crest, club.crest)[0];
  return (
    <NextMatch
      round={round} home={home} colours={colours} ground={groundOf(home ? createdAt : rival.id)}
      rival={{ name: rival.name, crest: rival.crest, note: rival.note, star }}
    >
      {children}
    </NextMatch>
  );
}

function Play({ squad, round }: { squad: Parameters<typeof playAction>[0]; round: number }) {
  const go = useNav((s) => s.go);
  const action = playAction(squad);
  const press = () => {
    if (action.label === "Jouer") return go({ t: "push", s: { id: "prematch" } });
    useArrival.setState({ slot: action.slot });
    go({ t: "tab", tab: "squad" });
  };
  return (
    <Button kind="primary" size="l" haptic="heavy" onPress={press}>
      {action.label === "Jouer" ? `Jouer la journée ${round}` : action.label}
    </Button>
  );
}
