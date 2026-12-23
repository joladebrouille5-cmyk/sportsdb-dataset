import { useState, type CSSProperties, type SyntheticEvent } from "react";

/** Largest enlargement of a picture on screen, in device pixels (spec 9.4). */
const MAX_SCALE = 1.25;

/**
 * For a cut-out drawn as tall as its frame asks: `--limit` is the tallest its own pixels allow on this screen, for
 * the CSS to stop at. Spread `style` on an ancestor of the picture and `onLoad` on the picture.
 */
export function useNaturalLimit() {
  const [limit, setLimit] = useState<number>();
  return {
    style: (limit ? { "--limit": `${limit}px` } : undefined) as CSSProperties | undefined,
    onLoad: (e: SyntheticEvent<HTMLImageElement>) =>
      setLimit(Math.floor((e.currentTarget.naturalHeight * MAX_SCALE) / (window.devicePixelRatio || 1))),
  };
}
