import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useNav } from "../../app/nav";
import { FORMATIONS } from "../../club/formations";
import { candidatesFor, type Candidate } from "../../club/replace";
import type { SlotRef, Squad } from "../../club/squad";
import type { Card, Catalog } from "../../data/catalog";
import { Button, usePressed } from "../components/Button";
import { createPace } from "./pace";

/** Height of a candidate's row, in pixels: the same in squad.css. */
const ROW = 66;
/** More rows than a phone ever mounts: their places in the list are given out in turn. */
const ROW_POOL = 28;
/** The rows' faces are drawn as the list allows (pace.ts). */
const pace = createPace();

export interface SquadSheetProps {
  slot: SlotRef;
  squad: Squad;
  /** The player's own cards. */
  cards: Card[];
  cat: Catalog;
  onChoose(cardId: string): void;
  onRemove(cardId: string): void;
  onClose(): void;
}

/** « Remplacer » : who holds the place, then every card of the club that could, the most useful first. */
export function SquadSheet({ slot, squad, cards, cat, onChoose, onRemove, onClose }: SquadSheetProps) {
  const id = squad[slot.zone][slot.index];
  const current = id ? cat.byId.get(id) : undefined;
  const pos = slot.zone === "xi" ? FORMATIONS[squad.formation][slot.index]!.pos : null;
  // The sheet starts up first: ranking the whole club and laying out its rows waits for the frame after.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setReady(true))));
    return () => cancelAnimationFrame(frame);
  }, []);
  const list = useMemo(
    () => (ready ? candidatesFor(squad, slot, cards, cat) : []),
    [ready, squad, slot.zone, slot.index, cards, cat],
  );
  return (
    <div className="sq-sheet">
      {current ? (
        <div className="sq-current">
          <div className="sq-current-who">
            <Portrait card={current} />
            <span className="sq-note sq-figure display num">{current.note}</span>
            <span className="sq-who">
              <span className="sq-name display display-line">{current.short}</span>
              <span className="sq-where display-line">
                {cat.clubs[current.club]?.name} · {current.pos}
              </span>
            </span>
          </div>
          <div className="sq-current-actions">
            <Button
              kind="secondary"
              onPress={() => {
                onClose();
                useNav.getState().go({ t: "push", s: { id: "card", cardId: current.id } });
              }}
            >
              Voir la fiche
            </Button>
            <Button kind="quiet" sfx="back" onPress={() => onRemove(current.id)}>
              Retirer
            </Button>
          </div>
        </div>
      ) : null}
      <p className="sq-head label">
        <span>{pos ? `Poste : ${pos}` : "Sur le banc"}</span>
        {list.length > 0 && <span>Effet sur l’équipe</span>}
      </p>
      {!ready ? (
        // Its room is held, so that the sheet does not grow under the finger.
        <div className="sq-list" style={{ "--count": cards.length } as CSSProperties} />
      ) : list.length === 0 ? (
        <div className="sq-none">
          <p>Personne pour ce poste.</p>
          <Button
            kind="secondary"
            onPress={() => {
              onClose();
              useNav.getState().go({ t: "tab", tab: "store" });
            }}
          >
            Aller à la boutique
          </Button>
        </div>
      ) : (
        <Candidates list={list} squad={squad} cat={cat} onChoose={onChoose} />
      )}
    </div>
  );
}

interface CandidatesProps {
  list: Candidate[];
  squad: Squad;
  cat: Catalog;
  onChoose(cardId: string): void;
}

/** The virtual list, on its own: scrolling it draws nothing else of the sheet again. */
function Candidates({ list, squad, cat, onChoose }: CandidatesProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({
    count: list.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW,
    overscan: 8,
    // React draws the new rows in its own time: forcing it inside the scroll event costs a frame.
    useFlushSync: false,
  });
  // The same function from one render to the next: a row on screen is not drawn again as the list moves.
  const latest = useRef(onChoose);
  latest.current = onChoose;
  const take = useCallback((cardId: string) => latest.current(cardId), []);
  const moving = virtual.isScrolling;
  // Set while rendering: the rows of this very render read it.
  pace.moving = moving;
  useEffect(() => {
    if (!moving) pace.settle();
  }, [moving]);
  // A list that scrolls fills its sheet, and the sheet then covers the team: not drawn while the list moves, it
  // gives the list its frames (squad.css).
  useEffect(() => {
    document.documentElement.toggleAttribute("data-list-moving", moving);
    return () => document.documentElement.removeAttribute("data-list-moving");
  }, [moving]);

  return (
    <div
      ref={scroller}
      className="sq-list"
      style={{ "--count": list.length } as CSSProperties}
      onScroll={(e) => pace.follow(e.currentTarget.scrollTop)}
    >
      <div style={{ height: virtual.getTotalSize(), position: "relative" }}>
        {virtual.getVirtualItems().map((row, _, mounted) => (
          <Row
            // A row that leaves lends its boxes to the one that comes in: cheaper than building new ones.
            key={row.index % Math.max(ROW_POOL, mounted.length)}
            candidate={list[row.index]!}
            where={whereIs(list[row.index]!, squad, cat)}
            top={row.start}
            onChoose={take}
          />
        ))}
      </div>
    </div>
  );
}

function whereIs({ at, card }: Candidate, squad: Squad, cat: Catalog): string {
  if (!at) return cat.clubs[card.club]?.name ?? "";
  return at.zone === "bench" ? "Sur le banc" : `Titulaire · ${FORMATIONS[squad.formation][at.index]!.pos}`;
}

interface RowProps {
  candidate: Candidate;
  where: string;
  top: number;
  onChoose(cardId: string): void;
}

const Row = memo(function Row({ candidate, where, top, onChoose }: RowProps) {
  const { card, dNote, dChem, at, fit } = candidate;
  const pressed = usePressed();
  const { sketched } = pace.useSketch(card.id);
  return (
    <button
      type="button"
      className="sq-row"
      data-candidate={card.id}
      data-in={at ? "" : undefined}
      data-sketch={sketched || undefined}
      style={{ transform: `translateY(${top}px)` }}
      // The choice has its own sound and vibration (Squad.tsx).
      onClick={() => onChoose(card.id)}
      {...pressed}
    >
      {/* A sketch keeps the face's chip and leaves the photo for later. */}
      {sketched ? <span className="sq-face" data-rarity={card.rarity} aria-hidden="true" /> : <Portrait card={card} />}
      <span className="sq-note">
        <span className="sq-figure display num">{card.note}</span>
        {!sketched && (
          <span className="sq-pos display" data-out={fit < 1 || undefined}>
            {card.pos}
            {fit < 1 && <span className="sr-only"> hors poste</span>}
          </span>
        )}
      </span>
      <span className="sq-who">
        <span className="sq-name display display-line">{card.short}</span>
        {!sketched && <span className="sq-where display-line">{where}</span>}
      </span>
      {!sketched && (
        <span className="sq-gain num">
          <Difference value={dNote} unit="note" />
          <Difference value={dChem} unit="collectif" />
        </span>
      )}
    </button>
  );
});

function Difference({ value, unit }: { value: number; unit: string }) {
  const sign = value > 0 ? "up" : value < 0 ? "down" : "same";
  return (
    <span data-sign={sign}>
      <b>{value > 0 ? `+${value}` : value < 0 ? `\u2212${-value}` : "0"}</b> {unit}
    </span>
  );
}

/** The player's face on a chip in the colour of his card's material: flat, a list draws many of them. */
function Portrait({ card }: { card: Card }) {
  return (
    <span className="sq-face" data-rarity={card.rarity} data-bleed="" aria-hidden="true">
      <img key={card.id} src={card.img} alt="" crossOrigin="anonymous" decoding="async" draggable={false} />
    </span>
  );
}
