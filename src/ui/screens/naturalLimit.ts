import { useState, type CSSProperties, type SyntheticEvent } from "react";

/** Largest enlargement of a picture on screen, in device pixels (spec 9.4). */
const MAX_SCALE = 1.25;

const tallest = (pixels: number) => Math.floor((pixels * MAX_SCALE) / (window.devicePixelRatio || 1));
const limitVar = (pixels: number) => ({ "--limit": `${tallest(pixels)}px` }) as CSSProperties;

/**
 * For a picture whose height is known before it loads: `--limit` from the first frame, to spread on an ancestor of it.
 * A screen that measures the picture as it arrives needs it there, and the picture does not change size once loaded.
 */
export const naturalLimit = limitVar;

/**
 * For a cut-out drawn as tall as its frame asks: `--limit` is the tallest its own pixels allow on this screen, for
 * the CSS to stop at. Spread `style` on an ancestor of the picture and `onLoad` on the picture.
 */
export function useNaturalLimit() {
  const [limit, setLimit] = useState<number>();
  return {
    style: limit ? limitVar(limit) : undefined,
    onLoad: (e: SyntheticEvent<HTMLImageElement>) =>
      setLimit(e.currentTarget.naturalHeight),
  };
}
