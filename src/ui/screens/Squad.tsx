import { animate, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLayers } from "../../app/Layers";
import { useScreenEntered, useScreenLeft } from "../../app/Stage";
import { useNav } from "../../app/nav";
import { squadChemistry } from "../../club/chemistry";
import { firstStep } from "../../club/firstSteps";
import { FORMATION_IDS, FORMATIONS, type FormationId } from "../../club/formations";
import { movedCards, sameSquad } from "../../club/replace";
import {
  autoBuild, changeFormation, firstTeam, isComplete, placeCard, removeCard, squadNote, type SlotRef, type Squad as Team,
} from "../../club/squad";
import { useGame } from "../../core/store";
import type { Card, Catalog } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { Backdrop } from "../components/Backdrop";
import { Button, usePressed } from "../components/Button";
import { MiniCard } from "../components/MiniCard";
import { Pitch } from "../components/Pitch";
import { Sheet } from "../components/Sheet";
import { TopBar } from "../components/TopBar";
import { CoachMark, coachKey } from "../coach/CoachMarks";
import { useFlights } from "./flights";
import { useArrival } from "./squadArrival";
import { SquadSheet } from "./SquadSheet";
import "./squad.css";

/** Between two cards of an automatic team, and for the sheet to be out of the way, in milliseconds. */
const STEP = 45;
const SHEET_AWAY = 150;
/** A first team: how long the empty pitch is looked at, and between two of its players as they arrive. */
const EMPTY_PITCH = 900;
const FIRST_STEP = 110;
/** The links are drawn once the cards are about to land. */
const DRAW_AFTER = 360;
const DRAW_AFTER_ENTRANCE = 560;

/** A team has been seen on this pitch since the game was opened: one emptied by hand is not born again. */
let born = false;

const change = (next: Team) => useGame.getState().update((s) => ({ ...s, squads: { ...s.squads, foot: next } }));
/** Runs `work` once the frame that answers the finger has been painted: laying out a new team takes several. */
const afterPaint = (work: () => void) => void requestAnimationFrame(() => setTimeout(work));

/** The player's football team: the eleven on the pitch, the collectif between them, and the bench. */
export function Squad() {
  const catalog = useGame((s) => s.catalog);
  // The stadium of the screen: the same at each visit.
  const photo = catalog?.backdrops[3 % catalog.backdrops.length];
  if (!catalog || !photo) return <TopBar title="Équipe" />;
  return (
    <Backdrop src={photo}>
      <TeamScreen catalog={catalog} />
    </Backdrop>
  );
}

function TeamScreen({ catalog }: { catalog: Catalog }) {
  const squad = useGame((s) => s.save.squads.foot);
  const owned = useGame((s) => s.save.owned);
  const showToast = useLayers((s) => s.showToast);
  const go = useNav((s) => s.go);
  const reduce = useReducedMotion();
  const entered = useScreenEntered();
  const left = useScreenLeft();
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const take = useFlights(root, squad, reduce);

  const cards = useMemo(() => Object.keys(owned).flatMap((id) => catalog.byId.get(id) ?? []), [catalog, owned]);
  const chemistry = useMemo(() => squadChemistry(squad, catalog), [squad, catalog]);
  const note = squadNote(squad, catalog);

  /** The place whose sheet is open. */
  const [open, setOpen] = useState<SlotRef | null>(null);
  /** The place another screen asked to see, ringed for a moment. */
  const [shown, setShown] = useState<SlotRef | null>(null);
  const [drawAfter, setDrawAfter] = useState(DRAW_AFTER_ENTRANCE);
  /** The sheet closes on a choice or a removal, which are heard and felt for themselves. */
  const [answered, setAnswered] = useState(false);
  const onSlot = useCallback((ref: SlotRef) => {
    setAnswered(false);
    setOpen(ref);
  }, []);
  // Gone to another screen, the sheet does not stay over it.
  useEffect(() => {
    if (left) setOpen(null);
  }, [left]);

  /** The sounds of the cards on their way. */
  const ticks = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hush = () => ticks.current.splice(0).forEach(clearTimeout);
  useEffect(() => hush, []);

  /**
   * Plays the way from the team on view to the one `build` makes of it, after the press has been seen: the sheet
   * starts to close, the formation's mark to slide.
   */
  const play = (
    build: (now: Team) => Team,
    { delay = 0, order, step = 0 }: { delay?: number; order?: (now: Team, next: Team) => string[]; step?: number } = {},
  ) =>
    afterPaint(() => {
      const now = useGame.getState().save.squads.foot;
      const next = build(now);
      if (next === now) return;
      hush();
      setShown(null);
      const moved = order?.(now, next);
      setDrawAfter(DRAW_AFTER + delay + (moved?.length ?? 0) * step);
      take({ delay, order: moved, step });
      change(next);
      if (moved && !reduce) {
        ticks.current = moved.map((_, i) =>
          setTimeout(() => sound.play("card_flip", { volume: 0.4 }), i * step + 120),
        );
      }
    });

  const pickFormation = (f: FormationId) => {
    sound.play("swap");
    haptic("light");
    play((now) => changeFormation(now, f, catalog));
  };

  const auto = (build = autoBuild, step = STEP) => {
    if (cards.length === 0) return showToast("Ton club n’a pas encore de joueur.");
    play(
      (now) => {
        const next = build(cards, now.formation, catalog);
        if (!sameSquad(next, now)) return next;
        showToast("C’est déjà ton meilleur onze.");
        return now;
      },
      { order: movedCards, step },
    );
  };

  // A first team is born under the eyes of its player: the pitch is empty, then the cards take their places.
  const unbuilt = useGame((s) => firstStep(s.save) === "equipe");
  // Decided as the screen is arrived on, not by what becomes of the team under the player's hands.
  const [awaited] = useState(() => !born && firstStep(useGame.getState().save) === "equipe");
  useEffect(() => {
    if (!unbuilt) born = true;
  }, [unbuilt]);
  useEffect(() => {
    if (!awaited || born || !unbuilt || !entered || left || open) return;
    const timer = setTimeout(() => {
      haptic("medium");
      auto(firstTeam, FIRST_STEP);
    }, EMPTY_PITCH);
    return () => clearTimeout(timer);
  }, [awaited, unbuilt, entered, left, open]);

  const choose = (ref: SlotRef, cardId: string) => {
    setAnswered(true);
    setOpen(null);
    sound.play("card_flip", { volume: 0.8 });
    haptic("medium");
    play((now) => placeCard(now, cardId, ref), { delay: SHEET_AWAY });
  };

  const remove = (cardId: string) => {
    setAnswered(true);
    setOpen(null);
    play((now) => removeCard(now, cardId), { delay: SHEET_AWAY });
  };

  // Until the first match: the way to it, and what to know before it.
  const rookie = useGame((s) => firstStep(s.save) === "match");
  const swapSeen = useGame((s) => s.save.seen.includes(coachKey("remplacer")));
  /** A team seen arriving is left to land before anything is said over it. */
  const settle = awaited ? 2200 : 600;
  const resting = entered && !left && open === null;
  /** The player pointed at: the first of the front line, at the top of the pitch. */
  const forward = () => {
    const slots = FORMATIONS[squad.formation];
    const top = slots.reduce((best, slot, i) => (slot.y < slots[best]!.y ? i : best), 0);
    return root.current?.querySelector(`[data-slot="xi:${top}"] .card`);
  };

  // Asked from a card's screen: the list is on the place before the screen comes in.
  const arrival = useArrival((s) => s.slot);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (!arrival || left || !box) return;
    const place = box.querySelector(`[data-slot="${arrival.zone}:${arrival.index}"]`);
    if (!place) return;
    const to = place.getBoundingClientRect();
    const from = box.getBoundingClientRect();
    box.scrollTop = arrival.zone === "bench" ? box.scrollHeight : box.scrollTop + to.top + to.height / 2 - from.top - from.height / 2;
  }, [arrival, left]);
  useEffect(() => {
    if (!arrival || left || !entered) return;
    setShown(arrival);
    useArrival.setState({ slot: null });
  }, [arrival, left, entered]);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), 2600);
    return () => clearTimeout(timer);
  }, [shown]);

  // The team runs out: the keeper first, then line by line.
  useLayoutEffect(() => {
    if (!entered || reduce) return;
    const players = [...root.current!.querySelectorAll(".pitch-player")];
    const run = players.map((el, i) =>
      el.animate(
        [{ transform: "translateY(-24px) scale(1.22)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 380, delay: i * 32, easing: "cubic-bezier(0.3, 1.2, 0.4, 1)", fill: "backwards" },
      ),
    );
    sound.play("swap", { volume: 0.6 });
    return () => run.forEach((a) => a.cancel());
  }, [entered]);

  return (
    <div ref={root} className="squad" data-waiting={!entered || undefined} data-sheet={open !== null || undefined} data-squad-ready="">
      <TopBar
        title="Équipe"
        right={
          <>
            <Figure label="Note" value={note} gold />
            <Figure label="Collectif" value={chemistry.total} />
          </>
        }
      />
      <Formations current={squad.formation} onPick={pickFormation} />
      <div ref={scroller} className="squad-scroll">
        <div className="squad-field" style={{ "--draw-delay": `${drawAfter}ms` } as CSSProperties}>
          <Pitch
            squad={squad}
            cat={catalog}
            chemistry={chemistry}
            selected={open ?? shown ?? undefined}
            onSlot={onSlot}
          />
        </div>
        <Bench
          squad={squad}
          cat={catalog}
          selected={open ?? shown}
          onSlot={onSlot}
          onAuto={() => auto()}
          onPlay={rookie && isComplete(squad) ? () => go({ t: "push", s: { id: "prematch" } }) : undefined}
          playAfter={settle}
        />
      </div>
      <CoachMark id="remplacer" when={rookie && resting} target={forward} side="below" delay={settle} />
      <CoachMark
        id="collectif"
        when={rookie && resting && swapSeen}
        target={() => root.current?.querySelector('[data-figure="collectif"]')}
        side="below"
        delay={700}
      />
      <Sheet open={open !== null} silentClose={answered} onClose={() => setOpen(null)} title={open && squad[open.zone][open.index] ? "Remplacer" : "Choisir un joueur"}>
        {open && (
          <SquadSheet
            slot={open}
            squad={squad}
            cards={cards}
            cat={catalog}
            onChoose={(id) => choose(open, id)}
            onRemove={remove}
            onClose={() => setOpen(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

const signed = (n: number) => (n > 0 ? `+${n}` : `\u2212${-n}`);

/** A figure of the head: it runs to its new value, and what it gained or lost shows for a moment. */
function Figure({ label, value, gold = false }: { label: string; value: number; gold?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const entered = useScreenEntered();
  const shown = useRef(0);
  const last = useRef<number | null>(null);
  const [delta, setDelta] = useState<{ by: number; n: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const write = (v: number) => {
      shown.current = v;
      el.textContent = String(Math.round(v));
    };
    if (reduce) return write(value);
    write(shown.current);
    if (!entered) return;
    const run = animate(shown.current, value, { duration: 0.7, ease: [0.22, 1, 0.36, 1], onUpdate: write });
    return () => run.stop();
  }, [value, reduce, entered]);

  // The value the screen opens with is no change.
  useEffect(() => {
    if (!entered) return;
    const was = last.current;
    last.current = value;
    if (was !== null && was !== value) setDelta((d) => ({ by: value - was, n: (d?.n ?? 0) + 1 }));
  }, [value, entered]);
  useEffect(() => {
    if (!delta) return;
    const timer = setTimeout(() => setDelta(null), 2200);
    return () => clearTimeout(timer);
  }, [delta]);

  return (
    <p className="squad-figure" data-figure={label.toLowerCase()} aria-label={`${label} : ${value}`}>
      <span className="label" aria-hidden="true">
        {label}
      </span>
      <span ref={ref} className={gold ? "squad-figure-value display num note-gold" : "squad-figure-value display num"} aria-hidden="true" />
      {delta && (
        <span key={delta.n} className="squad-delta num" data-down={delta.by < 0 || undefined} aria-hidden="true">
          {signed(delta.by)}
        </span>
      )}
    </p>
  );
}

/** The five formations on one line, the one played under an ivory block that slides. */
function Formations({ current, onPick }: { current: FormationId; onPick: (f: FormationId) => void }) {
  // The block leaves for the one touched at once, ahead of the team.
  const [picked, setPicked] = useState(current);
  useEffect(() => setPicked(current), [current]);
  return (
    <div className="squad-forms cut cut-line" role="group" aria-label="Formation">
      <span
        className="squad-forms-mark"
        aria-hidden="true"
        style={{ transform: `translateX(${FORMATION_IDS.indexOf(picked) * 100}%)` }}
      />
      {FORMATION_IDS.map((f) => (
        <FormationButton
          key={f}
          formation={f}
          chosen={f === picked}
          onPress={() => {
            if (f === picked) {
              sound.play("tap");
              haptic("selection");
              return;
            }
            setPicked(f);
            onPick(f);
          }}
        />
      ))}
    </div>
  );
}

function FormationButton({ formation, chosen, onPress }: { formation: FormationId; chosen: boolean; onPress: () => void }) {
  const pressed = usePressed();
  return (
    <button type="button" className="num" data-formation={formation} aria-pressed={chosen} onClick={onPress} {...pressed}>
      {formation}
    </button>
  );
}

interface BenchProps {
  squad: Team;
  cat: Catalog;
  selected: SlotRef | null;
  onSlot: (ref: SlotRef) => void;
  onAuto: () => void;
  /** The first match is still to be played: the way to it, once the team has landed. */
  onPlay?: () => void;
  playAfter: number;
}

/** The five substitutes. Its head stays above the navigation bar while the pitch scrolls (squad.css). */
function Bench({ squad, cat, selected, onSlot, onAuto, onPlay, playAfter }: BenchProps) {
  const reduce = useReducedMotion();
  return (
    <section className="squad-bench mat-ink grain" aria-label="Banc" data-first={onPlay ? "" : undefined}>
      <header>
        {!onPlay && (
          <h2 className="squad-bench-title display">
            <span className="tick" aria-hidden="true" />
            Banc
          </h2>
        )}
        <Button kind="secondary" sfx="swap" className="squad-auto" onPress={onAuto}>
          Équipe auto
        </Button>
        {onPlay && (
          <motion.div
            className="squad-play"
            initial={reduce ? false : { opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...spring.card, delay: reduce ? 0 : playAfter / 1000 }}
          >
            <Button kind="primary" onPress={onPlay}>
              Premier match
            </Button>
          </motion.div>
        )}
      </header>
      <ul>
        {squad.bench.map((id, index) => {
          const card: Card | undefined = id === null ? undefined : cat.byId.get(id);
          const ref: SlotRef = { zone: "bench", index };
          return (
            <li key={index} data-slot={`bench:${index}`} data-selected={(selected?.zone === "bench" && selected.index === index) || undefined}>
              {card ? (
                <div key={card.id} className="squad-sub" data-flight={card.id}>
                  <MiniCard card={card} onPress={() => onSlot(ref)} />
                </div>
              ) : (
                <SubEmpty index={index} onPress={() => onSlot(ref)} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SubEmpty({ index, onPress }: { index: number; onPress: () => void }) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="squad-sub-empty"
      aria-label={`Remplaçant ${index + 1} : place libre`}
      onClick={() => {
        sound.play("tap");
        haptic("selection");
        onPress();
      }}
      {...pressed}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  );
}
