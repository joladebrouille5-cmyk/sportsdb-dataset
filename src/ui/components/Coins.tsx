import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "../../fx/motion";
import "./components.css";

const format = new Intl.NumberFormat("fr-FR");
/** Height of a digit's row, in em. */
const ROW = 1.15;
/**
 * A column's strip: 0 to 9 twice, so that a digit can roll up to nine rows either way from where it rests, with one
 * more row at each end, seen through the window's edges. Row r of the strip shows (r − 1) mod 10.
 */
const STRIP = Array.from({ length: 22 }, (_, r) => (r + 9) % 10);
/**
 * A wheel's roll: fast off the mark, braking hard onto its digit and stopping dead there. No overshoot: next to
 * wheels at rest, a digit that goes past its row reads as a misaligned figure, not as play.
 */
const ROLL = { duration: 0.62, ease: [0.22, 1, 0.36, 1] } as const;
/** The wheels start one after the other from the units up, as a carry would move them. */
const STAGGER = 0.05;

/** The digits of a whole number, units first. */
const digitsOf = (n: number) => [...String(n)].reverse().map(Number);

/**
 * Where a wheel's roll starts and ends on its strip, from where it stands (`at`, possibly between two digits) to
 * `digit`: upwards through the next digits when the balance grows, downwards when it falls, at most nine rows.
 */
export function rollSpan(at: number, digit: number, up: boolean): [number, number] {
  const from = ((at % 10) + 10) % 10;
  if (up) return [from, digit >= from ? digit : digit + 10];
  return digit <= from ? [from, digit] : [from + 10, digit];
}

/** The game's coin: a disc struck with a star, inside a raised rim. Its size and colour are those of the text. */
export function CoinGlyph() {
  return (
    <svg className="coins-glyph" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="coins-glyph-disc" cx="12" cy="12" r="10.5" />
      <circle className="coins-glyph-rim" cx="12" cy="12" r="8.4" />
      <path className="coins-glyph-mark" d="m12 6 1.6 3.9 4.2.3-3.2 2.7 1 4.1-3.6-2.2-3.6 2.2 1-4.1-3.2-2.7 4.2-.3z" />
    </svg>
  );
}

/**
 * A coin balance whose digits roll to each new value like a counter's wheels: each changed digit turns to its new
 * figure, units first, the others a beat later. A digit added in front rolls in from 0 and fades in; one that goes
 * rolls to 0 and fades out. Read out as « 12 450 pièces ».
 */
export function Coins({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const target = Math.floor(Math.max(0, value));
  const length = digitsOf(target).length;
  // While wheels roll, the columns of the longer of the two balances; a column that goes is removed after its roll.
  const [roll, setRoll] = useState({ value: target, up: true, columns: length });
  if (roll.value !== target) {
    setRoll({ value: target, up: target > roll.value, columns: reduce ? length : Math.max(roll.columns, length) });
  }
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (roll.columns === length) return;
    const done = setTimeout(() => setRoll((r) => ({ ...r, columns: length })), 900 + roll.columns * STAGGER * 1000);
    return () => clearTimeout(done);
  }, [roll.columns, length]);

  const digits = digitsOf(target);
  return (
    <span className="coins num">
      <span className="coins-digits" aria-hidden="true">
        {Array.from({ length: roll.columns }, (_, i) => roll.columns - 1 - i).map((place) => (
          <Wheel
            key={place}
            place={place}
            digit={digits[place] ?? 0}
            present={place < length}
            up={roll.up}
            enter={mounted}
            reduce={reduce}
          />
        ))}
      </span>
      <CoinGlyph />
      <span className="sr-only">{format.format(target)} pièces</span>
    </span>
  );
}

type WheelProps = {
  place: number;
  digit: number;
  /** False for a leading digit the balance no longer has: it rolls to 0, fades out and gives up its room. */
  present: boolean;
  up: boolean;
  /** Added in front after the balance was first shown: opens its room, rolls in from 0 and fades in. */
  enter: boolean;
  reduce: boolean;
};

const EASE_ROOM = [0.22, 1, 0.36, 1] as const;

function Wheel({ place, digit, present, up, enter, reduce }: WheelProps) {
  const position = useMotionValue(enter ? 0 : digit);
  const opacity = useMotionValue(enter ? 0 : 1);
  const y = useTransform(position, (p) => `${-(p + 1) * ROW}em`);
  const room = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  // The digit's room: one that comes or goes in front opens or closes it, so the figures beside it slide over
  // instead of jumping. Set before paint, so that a new digit never shows at full width first.
  useLayoutEffect(() => {
    const el = room.current;
    const isFirst = first.current;
    first.current = false;
    if (!el || (isFirst && !enter)) return;
    if (reduce) {
      el.style.width = present ? "" : "0px";
      return;
    }
    const from = isFirst ? 0 : el.getBoundingClientRect().width;
    const to = present ? el.scrollWidth : 0;
    if (Math.abs(from - to) < 0.5) return;
    el.style.width = `${from}px`;
    const resize = animate(el, { width: [`${from}px`, `${to}px`] }, {
      duration: 0.32,
      ease: EASE_ROOM,
      delay: present ? 0 : place * STAGGER + 0.2,
    });
    void resize.then(() => {
      if (present) el.style.width = "";
    });
    return () => resize.stop();
  }, [present, enter, reduce, place]);

  useEffect(() => {
    const shown = present ? 1 : 0;
    if (reduce) {
      position.set(digit);
      opacity.set(shown);
      return;
    }
    const [from, to] = rollSpan(position.get(), digit, up);
    const delay = place * STAGGER;
    position.set(from);
    const turn = from === to ? null : animate(position, to, { ...ROLL, delay, onComplete: () => position.set(digit) });
    // A digit that goes is faded out as it starts to roll, so that a leading 0 is never read.
    const fade = opacity.get() === shown ? null : animate(opacity, shown, { duration: present ? 0.24 : 0.16, delay });
    return () => {
      turn?.stop();
      fade?.stop();
    };
  }, [place, digit, present, up, reduce, position, opacity]);

  // Both clip on purpose (data-bleed): the room its digit while it opens or closes, the window the rest of the strip.
  return (
    <span ref={room} className="coins-room" data-bleed="">
      <motion.span className="coins-wheel" data-bleed="" style={{ opacity }}>
        <motion.span className="coins-strip" style={{ y }}>
          {STRIP.map((d, r) => (
            <span key={r}>{d}</span>
          ))}
        </motion.span>
      </motion.span>
      {/* French grouping: a narrow space before each group of three. */}
      {place > 0 && place % 3 === 0 && <motion.span className="coins-gap" style={{ opacity }} />}
    </span>
  );
}
