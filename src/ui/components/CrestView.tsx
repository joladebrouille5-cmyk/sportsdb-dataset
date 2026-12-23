import { useId, type ReactNode } from "react";
import { needsKeyline, rimColor, type Crest, type CrestShape } from "../../club/crest";
import "./components.css";

/*
 * A club's crest as one drawing, on a 100 × 100 field: the outline, the two colours of its pattern, a border made of
 * a rim, a gap and an inner line, and the monogram. A shield and a pennant carry the letters on a chief, at their
 * head; the other shapes on a band across the middle. Flat colours only: no gradient, no glow.
 */

interface Outline {
  path: string;
  /** "chief": the letters on the head of the shape, the pattern under it; "band": across the middle. */
  head: "chief" | "band";
  /** Centre of the letters on a chief or a band, and the room they have. */
  y: number;
  width: number;
  /** The same on a plain field, where they stand alone. */
  plainY: number;
  plainWidth: number;
  plainHeight: number;
}

const OUTLINES: Record<CrestShape, Outline> = {
  ecu: {
    path: "M7 4H93V45C93 71 75 87 50 97C25 87 7 71 7 45Z",
    head: "chief", y: 24, width: 66, plainY: 43, plainWidth: 62, plainHeight: 44,
  },
  rond: {
    path: "M50 3A47 47 0 1 1 49.99 3Z",
    head: "band", y: 50, width: 60, plainY: 50, plainWidth: 54, plainHeight: 44,
  },
  bouclier: {
    path: "M15 7C27 11 39 3 50 3S73 11 85 7L95 19C88 27 87 37 90 46C97 72 76 88 50 98C24 88 3 72 10 46C13 37 12 27 5 19Z",
    head: "band", y: 49, width: 70, plainY: 48, plainWidth: 60, plainHeight: 42,
  },
  losange: {
    path: "M50 1L96 50L50 99L4 50Z",
    head: "band", y: 50, width: 58, plainY: 50, plainWidth: 46, plainHeight: 32,
  },
  hexa: {
    path: "M50 2L92 26V74L50 98L8 74V26Z",
    head: "band", y: 50, width: 64, plainY: 50, plainWidth: 62, plainHeight: 44,
  },
  fanion: {
    path: "M7 5H93C90 40 72 71 50 98C28 71 10 40 7 5Z",
    head: "chief", y: 22, width: 62, plainY: 32, plainWidth: 52, plainHeight: 32,
  },
};

/** The outline of a shape, for what draws it on its own (the boot screen traces it). */
export const crestOutline = (shape: CrestShape): string => OUTLINES[shape].path;

/** Width of a capital of Big Shoulders 900, in ems: the wide and the narrow ones, then the others. */
const WIDTHS: Record<string, number> = { M: 0.75, W: 0.8, I: 0.23, J: 0.36, "1": 0.32 };
const CAP_HEIGHT = 0.8;
const emWidth = (text: string): number => [...text].reduce((w, c) => w + (WIDTHS[c] ?? 0.49), 0);

/** Under this size the finest lines would turn to mush: one rim, and larger letters. */
const SMALL = 40;

export interface CrestViewProps {
  crest: Crest;
  /** Side of the square it is drawn in, in pixels: holds from 20 to 220. */
  size: number;
  /** Read by screen readers; without it the drawing is only there to be seen. */
  label?: string;
  className?: string;
}

export function CrestView({ crest, size, label, className }: CrestViewProps) {
  // Every drawing needs its own clip: two crests share the page.
  const clip = `crest${useId().replace(/\W/g, "")}`;
  const { shape, pattern, c1, c2, c3, mono, stars } = crest;
  const o = OUTLINES[shape];
  const small = size < SMALL;
  const plain = pattern === "uni";

  // From the edge inwards. A plain field shows its second colour on the rim.
  const rim = small ? 6 : shape === "rond" ? 3 : 3.4;
  const gap = small ? 0 : shape === "rond" ? 6.6 : 3;
  const line = small ? 0 : 1.3;
  const rimInk = rimColor(crest);
  // A pixel of ivory around a rim the background would swallow, whatever the size.
  const keyline = needsKeyline(crest) ? ((100 / size) * (stars ? 1 / 0.82 : 1)) : 0;

  const bandHalf = small ? 20 : 15;
  const chiefEnd = shape === "fanion" ? (small ? 42 : 38) : small ? 45 : 41;
  const y = plain ? o.plainY : o.y;
  const room = (plain ? o.plainWidth : o.width) + (small ? 12 : 0);
  const tallest = plain ? o.plainHeight : o.head === "chief" ? (small ? 36 : 29) : small ? 38 : 27;
  const fontSize = Math.min(tallest, room / Math.max(0.5, emWidth(mono) + 0.02 * mono.length));

  // Where the pattern shows: under the chief, or around the band. Its pieces stay inside the 100 × 100 square: the
  // diagonals are wide strokes, which the clip of the outline cuts clean.
  const top = !plain && o.head === "chief" ? chiefEnd : 0;
  const middle = top ? (top + 92) / 2 : 50;
  // One chevron under a chief; with a band across, one above it and one under.
  const chevrons = top ? [top + 9] : [17, 70];
  const patterns: Record<Crest["pattern"], ReactNode> = {
    uni: null,
    bande: <path d={`M2 ${middle - 40}L90 ${Math.min(100, middle + 34)}`} fill="none" stroke={c2} strokeWidth={25} />,
    tierce: <rect x={35} width={30} height={100} fill={c2} />,
    chevron: chevrons.map((apex) => (
      <path key={apex} d={`M2 ${apex + 29}L50 ${apex + 5}L98 ${apex + 29}`} fill="none" stroke={c2} strokeWidth={13} />
    )),
    rayures: [1, 3, 5].map((i) => <rect key={i} x={(i * 100) / 7} width={100 / 7} height={100} fill={c2} />),
    quartiers: (
      <>
        <rect width={50} height={middle} fill={c2} />
        <rect x={50} y={middle} width={50} height={100 - middle} fill={c2} />
      </>
    ),
  };

  const border = (width: number, color: string) => (
    <path d={o.path} fill="none" stroke={color} strokeWidth={width * 2} />
  );
  // A ribbon through a bouclier: it runs past the shield on both sides, its ends cut in.
  const ribbon = !plain && shape === "bouclier";

  return (
    <svg
      className={className ? `crest ${className}` : "crest"}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-crest={`${shape} ${pattern}`}
    >
      <defs>
        <clipPath id={clip}>
          <path d={o.path} />
        </clipPath>
      </defs>
      {/* Stars stand over the crest, which makes itself smaller for them. */}
      {Array.from({ length: stars }, (_, i) => (
        <path key={i} d={star(50 + (i - (stars - 1) / 2) * 19, 9, 8.5)} className="crest-star" />
      ))}
      <g transform={stars ? "translate(9 18) scale(0.82)" : undefined}>
        {/* Under the drawing, which leaves only its outer half to be seen. */}
        {keyline > 0 && <path className="crest-keyline" d={o.path} strokeWidth={keyline * 2} />}
        <g clipPath={`url(#${clip})`}>
          <rect width={100} height={100} fill={c1} />
          {patterns[pattern]}
          {!plain && o.head === "chief" && (
            <>
              <rect width={100} height={chiefEnd} fill={c1} />
              <rect y={chiefEnd - 1.2} width={100} height={small ? 4 : 2.4} fill={c3} />
            </>
          )}
          {!plain && o.head === "band" && !ribbon && (
            <>
              <rect y={o.y - bandHalf} width={100} height={bandHalf * 2} fill={c3} />
              <rect y={o.y - bandHalf + 2.4} width={100} height={bandHalf * 2 - 4.8} fill={c1} />
            </>
          )}
          {line > 0 && border(rim + gap + line, plain ? c3 : rimInk)}
          {gap > 0 && border(rim + gap, c1)}
          {border(rim, rimInk)}
        </g>
        {ribbon && (
          <>
            <path d={`M1 ${o.y - bandHalf}H99L93 ${o.y}L99 ${o.y + bandHalf}H1L7 ${o.y}Z`} fill={c3} />
            <path d={`M5 ${o.y - bandHalf + 2.4}H95L90.6 ${o.y}L95 ${o.y + bandHalf - 2.4}H5L9.4 ${o.y}Z`} fill={c1} />
          </>
        )}
        {/* The round crest's ring carries a mark at its head and at its foot. */}
        {shape === "rond" && !small && (
          <>
            <path d="M50 6.4L53.4 9.4L50 12.4L46.6 9.4Z" fill={c3} />
            <path d="M50 87.6L53.4 90.6L50 93.6L46.6 90.6Z" fill={c3} />
          </>
        )}
        <text
          className="crest-mono"
          x={50}
          y={y + (fontSize * CAP_HEIGHT) / 2}
          textAnchor="middle"
          fontSize={fontSize}
          letterSpacing={fontSize * 0.02}
          fill={c3}
        >
          {mono}
        </text>
        {/* Alone on a plain field, the letters stand between two rules. */}
        {plain && !small && (
          <>
            <rect x={35} y={y - (fontSize * CAP_HEIGHT) / 2 - 6} width={30} height={2} fill={c2} />
            <rect x={35} y={y + (fontSize * CAP_HEIGHT) / 2 + 4} width={30} height={2} fill={c2} />
          </>
        )}
      </g>
    </svg>
  );
}

/**
 * A light that crosses a crest at rest every few seconds, as on a card: laid over a CrestView of the same size. The
 * blade travels past the drawing, which hides it on purpose (data-bleed).
 */
export function CrestSheen({ shape, size }: { shape: CrestShape; size: number }) {
  const clip = `sheen${useId().replace(/\W/g, "")}`;
  return (
    <svg className="crest-light" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" data-bleed="">
      <defs>
        <clipPath id={clip}>
          <path d={OUTLINES[shape].path} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect className="crest-sheen" x={-30} width={16} height={100} fill="#ffffff" />
      </g>
    </svg>
  );
}

/** A five-pointed star of radius `r` around (x, y). */
function star(x: number, y: number, r: number): string {
  const points = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.42 : r;
    return `${(x + d * Math.cos(a)).toFixed(1)} ${(y + d * Math.sin(a)).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}
