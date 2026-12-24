import { animate } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useNav } from "../../app/nav";
import { useScreenEntered } from "../../app/Stage";
import { squadChemistry } from "../../club/chemistry";
import type { ClubProfile } from "../../club/crest";
import { FORMATIONS } from "../../club/formations";
import { clubNote, playAction, teamStar } from "../../club/hub";
import { squadNote, type Squad } from "../../club/squad";
import { useGame } from "../../core/store";
import { standings, userFixture, type SeasonState } from "../../modes/season";
import type { Card, Catalog } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button, usePressed } from "../components/Button";
import { CrestView } from "../components/CrestView";
import { Ordinal } from "../season/Ordinal";
import { TopBar } from "../components/TopBar";
import { HubObjectives } from "../objectives/HubObjectives";
import { HubSections } from "./HubSections";
import { useNaturalLimit } from "./naturalLimit";
import { useArrival } from "./squadArrival";
import "./hub.css";

/** The floodlit night stadium of the hub, and the pace of the cameras in its stands. */
const BACKDROP = 6;
const FLASH_EVERY = [4000, 10000] as const;
/** Under this height the crest and the figures give up some size. */
const SHORT_PHONE = 720;
/** A name longer than this is set smaller, to stand on two lines at most. */
const LONG_NAME = 16;

/** The home of the club: who it is, its football team and what to do with it, and the sections still to come. */
export function Hub() {
  const catalog = useGame((s) => s.catalog);
  const club = useGame((s) => s.save.club);
  const entered = useScreenEntered();
  const photo = catalog?.backdrops[BACKDROP % catalog.backdrops.length];
  if (!catalog || !club || !photo) return <TopBar title="Accueil" />;
  // Everything waits for the screen to come into view, then settles in turn (hub.css).
  return (
    <div className="hub-scene" data-arrived={entered || undefined}>
      <Backdrop src={photo} still flashEvery={FLASH_EVERY}>
        <ClubHome catalog={catalog} club={club} />
      </Backdrop>
    </div>
  );
}

function ClubHome({ catalog, club }: { catalog: Catalog; club: ClubProfile }) {
  const squads = useGame((s) => s.save.squads);
  const entered = useScreenEntered();
  const note = clubNote(squads, catalog);
  const [short] = useState(() => window.innerHeight < SHORT_PHONE);

  useEffect(() => {
    if (entered) sound.play("swap", { volume: 0.5 });
  }, [entered]);

  return (
    <div className="hub" data-hub-ready="">
      <header className="hub-club">
        <div className="hub-crest">
          <CrestView crest={club.crest} size={short ? 84 : 108} label="Blason du club" />
        </div>
        <div className="hub-identity">
          <h1 className="hub-name display" data-long={club.name.length > LONG_NAME || undefined}>
            {club.name}
          </h1>
          {note !== null && (
            <p className="hub-rating">
              <span className="label">Note du club</span>
              <Count value={note} className="hub-rating-value display note-gold num" />
            </p>
          )}
          <SeasonLine />
        </div>
        <SettingsButton />
      </header>
      <FootPanel catalog={catalog} squad={squads.foot} />
      <HubObjectives />
      <HubSections />
    </div>
  );
}

/** The way to the settings: the three faders of a mixing desk. */
function SettingsButton() {
  const go = useNav((s) => s.go);
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="hub-settings"
      aria-label="Réglages"
      onClick={() => {
        sound.play("tap");
        haptic("light");
        go({ t: "push", s: { id: "settings" } });
      }}
      {...pressed}
    >
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M6 3v5M6 13v8M12 3v11M12 19v2M18 3v2M18 10v11" />
        <path className="hub-settings-knobs" d="M3.5 9h5v3h-5zM9.5 15h5v3h-5zM15.5 6h5v3h-5z" />
      </svg>
    </button>
  );
}

/** Where the club stands: its division, and its rank once a round has been played. Nothing before the first season. */
function SeasonLine() {
  const season = useGame((s) => s.save.season);
  if (!season) return null;
  const rank = season.round > 1 || season.done ? standings(season).findIndex((r) => r.club === "user") + 1 : 0;
  return (
    <p className="hub-season display">
      <span>Division {season.division}</span>
      {rank > 0 && <span className="hub-rank"><Ordinal rank={rank} /></span>}
    </p>
  );
}

/** The next opponent, over the button that goes to meet it. */
function NextRival({ season }: { season: SeasonState }) {
  const fixture = userFixture(season);
  if (!fixture) return <p className="hub-next display">Saison terminée</p>;
  const home = fixture.home === "user";
  const rival = season.clubs.find((c) => c.id === (home ? fixture.away : fixture.home))!;
  return (
    <p className="hub-next">
      <CrestView crest={rival.crest} size={26} />
      <span className="hub-next-name display display-line">{rival.name}</span>
      <span className="hub-next-where">J{fixture.round} · {home ? "à domicile" : "à l’extérieur"}</span>
    </p>
  );
}

/** The football section: its star standing out of the panel, the team's two figures, and the way to the next match. */
function FootPanel({ catalog, squad }: { catalog: Catalog; squad: Squad }) {
  const go = useNav((s) => s.go);
  const star = useMemo(() => teamStar(squad, catalog), [squad, catalog]);
  const chemistry = useMemo(() => squadChemistry(squad, catalog), [squad, catalog]);
  const note = squadNote(squad, catalog);
  const action = playAction(squad);
  const season = useGame((s) => s.save.season);
  const over = season?.done === true;

  const press = () => {
    // Straight to the pre-match, which draws the first season; a season over ends on its own tab.
    if (action.label === "Jouer") return go(over ? { t: "tab", tab: "season" } : { t: "push", s: { id: "prematch" } });
    useArrival.setState({ slot: action.slot });
    go({ t: "tab", tab: "squad" });
  };

  return (
    <section className="hub-foot" aria-labelledby="hub-foot-title" data-empty={!star || undefined}>
      <div className="hub-face" data-bleed="" aria-hidden="true">
        <PitchMarks />
      </div>
      <div className="hub-stage">
        {star ? <Star key={star.id} card={star} /> : <EmptyPitch squad={squad} />}
        {/* The light that crosses the panel, over its picture and under its words. */}
        <div className="hub-sweep" data-bleed="" aria-hidden="true">
          <i />
        </div>
        <div className="hub-team">
          <h2 id="hub-foot-title" className="hub-title display">
            <span className="tick" aria-hidden="true" />
            Football
          </h2>
          {star && (
            <>
              <p className="hub-figure">
                <span className="label">Note</span>
                <Count value={note} className="hub-note display note-gold num" />
              </p>
              <p className="hub-figure">
                <span className="label">Collectif</span>
                <Count value={chemistry.total} className="hub-chemistry display num" />
              </p>
            </>
          )}
        </div>
        {star && (
          <p className="hub-caption">
            <span className="hub-caption-name display">{star.short}</span>
            <span className="hub-caption-pos display">{star.pos}</span>
          </p>
        )}
      </div>
      <div className="hub-action">
        {season && <NextRival season={season} />}
        <Button kind="primary" size="l" onPress={press} className="hub-play">
          {action.label === "Jouer" && over ? "Fin de saison" : action.label}
        </Button>
      </div>
    </section>
  );
}

/** The star of the team, cut out at the chest, lit from the right. */
function Star({ card }: { card: Card }) {
  const src = card.imgHi ?? card.img;
  const limit = useNaturalLimit();
  return (
    <div className="hub-star" data-bleed="">
      <div className="hub-bust" style={limit.style}>
        <img src={src} alt={card.name} onLoad={limit.onLoad} draggable={false} />
        {/* The side away from the floodlight, shaded through the athlete's own outline. */}
        <span
          className="hub-shade"
          aria-hidden="true"
          style={{ maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` }}
        />
      </div>
    </div>
  );
}

/** A team with nobody in it: its pitch, and the eleven places waiting. */
function EmptyPitch({ squad }: { squad: Squad }) {
  return (
    <div className="hub-empty" aria-hidden="true">
      <div className="hub-ground">
        <PitchMarks full />
        {FORMATIONS[squad.formation].map((slot, i) => (
          <i key={i} style={{ "--x": slot.x, "--y": slot.y } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

/** Chalk: the halfway line and the centre circle, or a whole pitch from above. */
function PitchMarks({ full = false }: { full?: boolean }) {
  return full ? (
    <svg className="hub-chalk" viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 2H98V128H2Z M2 65H98 M26 2V22H74V2 M26 128V108H74V128 M38 2V9H62V2 M38 128V121H62V128" />
      <ellipse cx="50" cy="65" rx="15" ry="13" />
    </svg>
  ) : (
    <svg className="hub-chalk" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <path d="M16 46H160" />
      <circle cx="50" cy="46" r="34" />
      <circle cx="50" cy="46" r="1.2" />
    </svg>
  );
}

/** A figure that runs up to its value once the screen is in view. */
function Count({ value, className }: { value: number; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const entered = useScreenEntered();
  const reduce = useReducedMotion();
  const shown = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current!;
    const write = (v: number) => {
      shown.current = v;
      el.textContent = String(Math.round(v));
    };
    if (reduce) return write(value);
    write(shown.current);
    if (!entered) return;
    const run = animate(shown.current, value, { duration: 0.8, delay: 0.15, ease: [0.22, 1, 0.36, 1], onUpdate: write });
    return () => run.stop();
  }, [value, entered, reduce]);

  return <span ref={ref} className={className} />;
}
