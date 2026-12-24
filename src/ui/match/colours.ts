/**
 * The colours of the two clubs during a match, for all that says « us » or « them »: shirts, score bug, bands, bars.
 */
import { contrast, type Crest } from "../../club/crest";

export interface SideColours {
  /** The shirt, and the band behind a name. */
  main: string;
  /** The second colour: shorts, edges. Never the main one. */
  trim: string;
  /** What is read on `main`. */
  ink: string;
}

const WHITE = "#f7f5f0";
const BLACK = "#121212";
/** Two colours closer than this are one colour from the stand. */
const APART = 0.26;

/** A colour in OKLab, where distances are those the eye sees. */
function oklab(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Whether two colours are told apart at a glance. */
export function apart(a: string, b: string): boolean {
  const [x, y] = [oklab(a), oklab(b)];
  // Hue counts more than lightness: two greens are two greens.
  return Math.hypot(0.8 * (x[0] - y[0]), 1.9 * (x[1] - y[1]), 1.9 * (x[2] - y[2])) >= APART;
}

const inkOn = (behind: string): string => (contrast(WHITE, behind) >= contrast(BLACK, behind) ? WHITE : BLACK);

function dress(main: string, crest: Crest): SideColours {
  const trim = [crest.c2, crest.c1, crest.c3].find((c) => c !== main && apart(c, main)) ?? inkOn(main);
  return { main, trim, ink: contrast(crest.c3, main) >= 4.5 ? crest.c3 : inkOn(main) };
}

/** Home, then away. The home club plays in its own colour; the visitor changes when the two are close. */
export function matchColours(home: Crest, away: Crest): [SideColours, SideColours] {
  const visitor = [away.c1, away.c2, away.c3, WHITE, BLACK].find((c) => apart(c, home.c1))!;
  return [dress(home.c1, home), dress(visitor, away)];
}

/** A club on its own, in its own colour. */
export const clubColours = (crest: Crest): SideColours => dress(crest.c1, crest);
