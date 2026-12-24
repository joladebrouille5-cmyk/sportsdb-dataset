import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { hashSeed } from "../../core/rng";
import { useGame } from "../../core/store";
import { STAT_LABELS, type Card, type Rarity } from "../../data/catalog";
import { haptic } from "../../fx/haptics";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { useTilt } from "../../fx/tilt";
import { usePressed } from "./Button";
import { ClubBadge } from "./ClubBadge";
import { Flag } from "./Flag";
import "./card.css";

export type CardSize = "s" | "m" | "l";

export interface CardViewProps {
  card: Card;
  /** "s" and "m" for grids and rows; "l" is the opened card: large photo, given name, stats written in full. */
  size: CardSize;
  /** Leans with the phone (with the pointer on a computer), and its reflections follow. For one card on screen. */
  tilt?: boolean;
  /** A tap turns it over to its facts. */
  flippable?: boolean;
}

/** Largest enlargement of an image on screen, in device pixels (spec 9.4). */
const MAX_SCALE = 1.25;
/** A tilted card comes closer to the eye by up to this much: the size limit leaves room for it. */
const TILT_ROOM = 1.04;
/** Heights of the catalog's images, in pixels. A photo's own is read once it has loaded: 25 large ones are taller. */
const PHOTO_H = 360;
const PHOTO_HI_H = 500;
const BADGE_H = 160;
/** The light crosses a card every six seconds (card-sweep in card.css), each card at its own moment. */
const SWEEP_MS = 6000;
/** How far a card rises towards the eye half-way through its turn, in pixels. */
const LIFT = 46;

/**
 * Portraits whose head leans into the rating's corner, by player: how far they stand to the right, in hundredths of
 * the card's width. Measured on the photos: in all the others the corner is free.
 */
const ASIDE: Record<string, number> = {
  "34155491": 14, // Matz Sels
  "34170137": 11, // Callum Hudson-Odoi
  "34194471": 7, // James McAtee
  "34220284": 6, // Darío Osorio
  "34170033": 5, // Nicolás Domínguez
  "34170409": 5, // Kō Itakura
  "34236581": 5, // Igor Jesus
  "34145363": 4, // Simon Moore
};

const MATERIALS = ["mat-bronze", "mat-silver", "mat-gold", "mat-obsidian"] as const;

/** The tallest an image `natural` pixels high may be shown, in CSS pixels, on a screen of density `dpr`. */
export function imageCap(natural: number, dpr: number, room = 1): number {
  return Math.floor((natural * MAX_SCALE) / dpr / room);
}

/** Advance widths of the display type's capitals, in em (Big Shoulders Display 900). */
const ADVANCE: Record<string, number> = {
  " ": 0.22, "'": 0.203, "-": 0.446, ".": 0.25, "’": 0.251, A: 0.478, B: 0.4725, C: 0.49, D: 0.495, E: 0.408, F: 0.406,
  G: 0.493, H: 0.485, I: 0.23, J: 0.4525, K: 0.4965, L: 0.402, M: 0.745, N: 0.543, O: 0.4965, P: 0.4705, Q: 0.4965,
  R: 0.477, S: 0.474, T: 0.419, U: 0.487, V: 0.494, W: 0.8, X: 0.471, Y: 0.465, Z: 0.418, Æ: 0.684, Ð: 0.544, Đ: 0.544,
  Þ: 0.469, Ł: 0.48, Ø: 0.4965,
};
const WIDEST = 0.8;
/** Letter-spacing of .display, in em. */
const TRACKING = 0.01;

/** Width in em of a name set in capitals of the display type. An accent does not widen its letter. */
export function nameWidth(name: string): number {
  let em = 0;
  for (const letter of name.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "")) {
    em += (ADVANCE[letter] ?? WIDEST) + TRACKING;
  }
  return em;
}

/** Type size of a name on one line, in hundredths of the card's width: `most`, or less to fit in `room`. */
export function nameSize(name: string, most: number, room: number): number {
  return Math.min(most, Math.floor((room / nameWidth(name)) * 100) / 100);
}

/**
 * A name in two lines, from the full name and the short one the cards use: « Harry » above « Kane ». When the short
 * name is not the end of the full one (« Bernardo », for Bernardo Silva), the full name goes above it.
 */
export function splitName({ name, short }: Pick<Card, "name" | "short">): { first: string | null; last: string } {
  if (name === short) return { first: null, last: short };
  // « N. Williams »: the first name is written in full above.
  const last = short.replace(/^\p{L}\. /u, "");
  const at = name.length - last.length;
  if (at > 1 && name[at - 1] === " " && name.slice(at).toLowerCase() === last.toLowerCase()) {
    return { first: name.slice(0, at - 1), last };
  }
  return { first: name, last: short };
}

/** Room for a name in its band, and its largest type sizes, alone or under a first name, in hundredths of the width. */
const NAME_ROOM = 85;
const NAME_ALONE = 14;
const NAME_UNDER = 13;

/**
 * What a card writes on its band: the short name on "s" and "m", both names on "l". The type steps down so that the
 * longest name is written whole on one line; its size is in hundredths of the card's width.
 */
export function cardName(
  card: Pick<Card, "name" | "short">,
  size: CardSize,
): { first: string | null; last: string; fontSize: number } {
  const { first, last } = size === "l" ? splitName(card) : { first: null, last: card.short };
  return { first, last, fontSize: nameSize(last, first ? NAME_UNDER : NAME_ALONE, NAME_ROOM) };
}

/** A stat's label on a small card: the first letters of its main word. « Attaque » → « Att », « Au sol » → « sol ». */
export function shortLabel(label: string): string {
  return label.slice(label.lastIndexOf(" ") + 1).slice(0, 3);
}

/** What a card says of itself to its stylesheet: the sport's light, and the moment its own sweep starts. */
export function cardVars(card: Card): CSSProperties {
  return {
    "--sport": `var(--${card.sport})`,
    "--sweep": `${-(hashSeed(card.id) % SWEEP_MS)}ms`,
  } as CSSProperties;
}

/** The bare object: a plate of its material, and the frame around it. */
export function Plate({ rarity }: { rarity: Rarity }) {
  return (
    <>
      <span className={`card-plate ${MATERIALS[rarity]}`} />
      {rarity === 3 && (
        <>
          {/* The sheet of colours is larger than its mask and slides under it. */}
          <span className="card-sheen" data-bleed="">
            <i />
          </span>
          <span className="card-leaf mat-leaf" />
        </>
      )}
      <span className={rarity === 3 ? "card-frame mat-leaf" : "card-frame"} />
    </>
  );
}

/** The athlete standing in the card, lit on one side by the sport's floodlight. The recess is drawn in card.css. */
export function Athlete({ card, hi = null, room = 1 }: { card: Card; hi?: string | null; room?: number }) {
  const src = hi ?? card.img;
  return (
    <span className="card-window" data-bleed="">
      {card.rarity === 3 && <span className="card-pitch mat-leaf" />}
      <Bust key={src} src={src} height={hi ? PHOTO_HI_H : PHOTO_H} room={room} aside={ASIDE[card.pid]} />
    </span>
  );
}

function Bust({ src, height, room, aside }: { src: string; height: number; room: number; aside?: number }) {
  const [natural, setNatural] = useState(height);
  const cap = imageCap(natural, window.devicePixelRatio || 1, room);
  // In the element's own style: the url() of a custom property would be resolved against the stylesheet.
  const outline = `url("${src}"), url("${src}")`;
  return (
    <span className="card-bust" style={{ "--cap": `${cap}px`, "--aside": aside } as CSSProperties}>
      <span className="card-ground" />
      {/* Fetched the way a mask is, so the photo and its rim light share one download. */}
      <img
        className="card-photo"
        src={src}
        alt=""
        crossOrigin="anonymous"
        decoding="async"
        draggable={false}
        onLoad={(e) => setNatural(e.currentTarget.naturalHeight)}
      />
      <span className="card-rim" style={{ WebkitMaskImage: outline, maskImage: outline }} />
    </span>
  );
}

/** The light that crosses a card every six seconds. Beside the face, not in it (see card.css). */
export function Shine() {
  return (
    <span className="card-shine" data-bleed="" aria-hidden="true">
      <i />
    </span>
  );
}

function Band({ card, size }: { card: Card; size: CardSize }) {
  const { first, last, fontSize } = cardName(card, size);
  return (
    <div className="card-band">
      {first && <p className="card-first">{first}</p>}
      <p className="card-name display" style={{ fontSize: `${fontSize}cqw` }}>
        {last}
      </p>
    </div>
  );
}

/** The three stats, read out as one sentence with their full labels. */
function Stats({ card, full }: { card: Card; full: boolean }) {
  const labels = STAT_LABELS[card.sport];
  const sentence = labels.map((label, i) => `${label} ${card.stats[i]}`).join(", ");
  return (
    <div className="card-stats" role="img" aria-label={sentence}>
      {labels.map((label, i) => (
        <p key={label}>
          <span className="card-stat display">{card.stats[i]}</span>
          <span className="card-label">{full ? label : shortLabel(label)}</span>
        </p>
      ))}
    </div>
  );
}

function Front({ card, size, tilt }: { card: Card; size: CardSize; tilt: boolean }) {
  const large = size === "l";
  return (
    <>
      <div className="card-face">
        <Plate rarity={card.rarity} />
        <Athlete card={card} hi={large ? card.imgHi : null} room={tilt ? TILT_ROOM : 1} />
        <p className={card.rarity === 3 ? "card-note display note-gold" : "card-note display"}>{card.note}</p>
        <p className="card-pos display">{card.pos}</p>
        <div className="card-from">
          <ClubBadge id={card.club} size={48} />
          <Flag iso={card.nation} size={24} />
        </div>
        <Band card={card} size={size} />
        <Stats card={card} full={large} />
        {tilt && <Glare />}
      </div>
      <Shine />
    </>
  );
}

function Back({ card, size, tilt }: { card: Card; size: CardSize; tilt: boolean }) {
  const club = useGame((s) => s.catalog?.clubs[card.club]);
  const nation = useGame((s) => s.catalog?.nations[card.nation]);
  const badgeCap = imageCap(BADGE_H, window.devicePixelRatio || 1, TILT_ROOM);
  // The smallest card has room for the crest and the flag only, which carry their names for screen readers.
  const named = size !== "s";
  return (
    <>
      <div className="card-face card-face--back">
        <Plate rarity={card.rarity} />
        <div className="card-back">
          <div className="card-home">
            <div className="card-spot" style={{ "--cap": `${badgeCap}px` } as CSSProperties}>
              <ClubBadge id={card.club} size={48} />
            </div>
            <div className="card-origin">
              {named && <p className="card-club display">{club?.name}</p>}
              <p className="card-nation">
                <Flag iso={card.nation} size={24} />
                {named && <span>{nation}</span>}
              </p>
            </div>
          </div>
          <Band card={card} size={size} />
          <ul className="card-facts">
            {card.facts.map((fact) => (
              <li key={fact}>
                <span className="tick" aria-hidden="true" />
                <span>{fact}</span>
              </li>
            ))}
          </ul>
        </div>
        {tilt && <Glare />}
      </div>
      <Shine />
    </>
  );
}

/** A window reflected in the card's varnish, which slides as it leans. */
function Glare() {
  return (
    <span className="card-glare" data-bleed="" aria-hidden="true">
      <i />
    </span>
  );
}

/**
 * The two faces of a card that turns over like an object: it rises, spins on its axis and lands with a small bounce.
 * Under reduced motion the front fades to the back instead. One value drives it all, from 0 (front) to 1 (back),
 * without a React render per frame.
 */
function Turn({ flipped, front, back }: { flipped: boolean; front: ReactNode; back: ReactNode }) {
  const reduce = useReducedMotion();
  const turn = useMotionValue(flipped ? 1 : 0);
  useEffect(() => {
    const run = animate(turn, flipped ? 1 : 0, reduce ? { duration: dur.base, ease: "easeInOut" } : spring.card);
    return () => run.stop();
  }, [turn, flipped, reduce]);

  const rotateY = useTransform(turn, (t) => (reduce ? 0 : t * 180));
  const z = useTransform(turn, (t) => (reduce ? 0 : Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * LIFT));
  const fade = useTransform(turn, (t) => (reduce ? 1 - t : 1));
  // The face that is turned away is hidden for good once it has gone: not painted, and not read out.
  const frontSeen = useTransform(turn, (t) => (t < 0.98 ? "visible" : "hidden"));
  const backSeen = useTransform(turn, (t) => (t > 0.02 ? "visible" : "hidden"));

  return (
    <motion.div className="card-turn" data-flat={reduce || undefined} style={{ rotateY, z }}>
      <motion.div className="card-side" style={{ visibility: frontSeen, opacity: fade }}>
        {front}
      </motion.div>
      <motion.div className="card-side card-side--back" style={{ visibility: backSeen }}>
        {back}
      </motion.div>
    </motion.div>
  );
}

/** The turn of a card nobody has tapped yet. */
const NEVER_TURNED = { id: "", flipped: false };

/**
 * A player's card. It takes the width of the box that holds it and keeps its proportions (100 × 146); its material
 * says its rarity. See card.css for how it is drawn.
 */
export const CardView = memo(function CardView({ card, size, tilt = false, flippable = false }: CardViewProps) {
  // Kept with the id of the card: another one shown in its place starts on its front, and so does the first one if it
  // comes back, since a change of card forgets the turn.
  const [turned, setTurned] = useState(NEVER_TURNED);
  const known = turned.id === card.id;
  if (!known && turned !== NEVER_TURNED) setTurned(NEVER_TURNED);
  const flipped = known && turned.flipped;
  const lean = useRef<HTMLDivElement>(null);
  useTilt(lean, { max: 12, enabled: tilt });
  const pressed = usePressed();

  const flip = () => {
    sound.play("card_flip");
    haptic("light");
    setTurned({ id: card.id, flipped: !flipped });
  };

  const front = <Front card={card} size={size} tilt={tilt} />;
  // The back exists once the card has been turned: most cards of a screen never are.
  const back = known && <Back card={card} size={size} tilt={tilt} />;
  return (
    <div
      className={`card card--${size}`}
      data-rarity={card.rarity}
      data-tilt={tilt || undefined}
      style={cardVars(card)}
      {...(flippable && pressed)}
    >
      {tilt || flippable ? (
        <div ref={lean} className="card-lean">
          {/* Another card is another object: it does not inherit the angle of the one before. */}
          {flippable ? <Turn key={card.id} flipped={flipped} front={front} back={back} /> : front}
        </div>
      ) : (
        front
      )}
      {flippable && (
        <button type="button" className="card-hit" aria-label="Retourner la carte" aria-pressed={flipped} onClick={flip} />
      )}
    </div>
  );
});
