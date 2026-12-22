import { memo, type CSSProperties } from "react";
import type { Card, FootPos } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";
import { usePressed } from "./Button";
import { Athlete, Plate, Shine, cardVars, nameSize, nameWidth } from "./CardView";
import "./card.css";

export interface MiniCardProps {
  card: Card;
  /** The slot he plays in, when it is not his own position. */
  pos?: FootPos;
  /** How well the slot suits him: his own (1), close to it (0.9), far from it (0.8). */
  fit?: 1 | 0.9 | 0.8;
  onPress?: () => void;
}

/** Room for a name, in hundredths of the card's width, and its size at the narrowest a mini-card is shown (64 px). */
const ROOM = 95;
const SMALLEST = (11 / 64) * 100;

/**
 * How a short name is set on the pitch: its type size, in hundredths of the card's width (11 px at least, card.css),
 * and how much a single word too long for the narrowest card is condensed. A longer name in several words takes two
 * lines.
 */
export function miniName(short: string): { size: number; squeeze: number } {
  const word = Math.max(...short.split(/[ -]/).map(nameWidth));
  return {
    size: nameSize(short, SMALLEST, ROOM),
    squeeze: Math.min(1, Math.floor((ROOM / (word * SMALLEST)) * 1000) / 1000),
  };
}

/**
 * A player on the pitch: rating, position of his slot, photo and short name. Red says he is out of position. It takes
 * the width of the box that holds it, 64 px or more, and keeps its proportions.
 */
export const MiniCard = memo(function MiniCard({ card, pos = card.pos, fit = 1, onPress }: MiniCardProps) {
  const pressed = usePressed(onPress !== undefined);
  const out = fit < 1 || pos !== card.pos;
  const { size, squeeze } = miniName(card.short);
  const body = (
    <>
      <span className="card-face">
        <Plate rarity={card.rarity} />
        <Athlete card={card} />
        <span className={card.rarity === 3 ? "card-note display note-gold" : "card-note display"}>{card.note}</span>
        <span className="card-pos display" data-out={out || undefined}>
          {pos}
          {out && <span className="sr-only"> hors poste</span>}
        </span>
        <span className="card-band">
          <span
            className="card-name display"
            style={{ fontSize: `max(11px, ${size}cqw)`, scale: squeeze < 1 ? `${squeeze} 1` : undefined } as CSSProperties}
          >
            {card.short}
          </span>
        </span>
      </span>
      <Shine />
    </>
  );
  const look = { className: "card card--mini", "data-rarity": card.rarity, style: cardVars(card) };
  if (!onPress) return <div {...look}>{body}</div>;
  return (
    <button
      type="button"
      {...look}
      {...pressed}
      onClick={() => {
        sound.play("tap");
        haptic("selection");
        onPress();
      }}
    >
      {body}
    </button>
  );
});
