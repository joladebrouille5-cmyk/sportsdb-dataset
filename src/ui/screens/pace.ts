/**
 * Drawing a list at its own pace. Drawing a card, or a row with a face, takes a slow phone more than a frame: a place
 * mounted while the list moves shows a sketch first (a few boxes), and the sketches are drawn in full one per frame,
 * as soon as the list is slow enough to be read.
 */
import { useEffect, useRef, useState } from "react";

/** Past this speed, in pixels a second, the list only shows sketches: nobody reads what goes by that fast. */
const RUSHING = 1500;

export function createPace() {
  /** The places still sketched, the oldest first. */
  const sketches = new Set<() => void>();
  let drawing = 0;
  let rushing = false;
  let y = 0;
  let time = 0;

  /** Draws one sketched place per frame while the list is not rushing. */
  function draw(): void {
    if (drawing || rushing || sketches.size === 0) return;
    drawing = requestAnimationFrame(() => {
      drawing = 0;
      const [next] = sketches;
      if (next && !rushing) {
        sketches.delete(next);
        next();
      }
      draw();
    });
  }

  const pace = {
    /** Whether the list moves: set by the list as it renders, so that the places of that very render read it. */
    moving: false,
    /** Reads the list's speed from where it is now. */
    follow(position: number): void {
      const now = performance.now();
      // A first move, or one after a rest, has no speed yet.
      const elapsed = now - time;
      rushing = elapsed < 200 && (Math.abs(position - y) / Math.max(elapsed, 8)) * 1000 > RUSHING;
      y = position;
      time = now;
      draw();
    },
    /** The list has stopped. */
    settle(): void {
      rushing = false;
      draw();
    },
    /**
     * For a place that shows `id`, and is given another one as the list moves: `sketched` while it only shows its
     * sketch, `filled` once it has been drawn over one.
     */
    useSketch(id: string): { sketched: boolean; filled: boolean } {
      const [drawn, setDrawn] = useState(() => (pace.moving ? "" : id));
      if (!pace.moving && drawn !== id) setDrawn(id);
      const sketched = pace.moving && drawn !== id;
      const after = useRef("");
      if (sketched) after.current = id;
      useEffect(() => {
        if (drawn === id) return;
        const fill = () => setDrawn(id);
        sketches.add(fill);
        draw();
        return () => void sketches.delete(fill);
      }, [drawn, id]);
      return { sketched, filled: after.current === id && !sketched };
    },
  };
  return pace;
}
