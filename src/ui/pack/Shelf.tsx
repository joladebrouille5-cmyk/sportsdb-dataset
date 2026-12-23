import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { ShelfItem } from "../../economy/shelf";
import { haptic } from "../../fx/haptics";
import { useReducedMotion } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { packArt, PackView } from "../components/PackView";

export interface ShelfProps {
  items: ShelfItem[];
  /** The pack in the light. */
  index: number;
  onIndex: (index: number) => void;
  /** A tap on the pack in the light; a tap on another one brings it there. */
  onPress: (item: ShelfItem) => void;
  /** The pack that has left for its opening, or is not back yet: its place is empty. */
  gone: string | null;
  /** Where the pack in the light stands, for its travel. */
  packRef: (el: HTMLDivElement | null) => void;
}

/** How a pack stands away from the light, per place: smaller, turned towards the middle, drawn closer, in the dark. */
const SMALLER = 0.24;
const TURNED = 26;
const CLOSER = 0.13;
const DARKER = 0.66;

/** The shelf has stopped when it has not moved for this long. */
const STOPPED_MS = 200;

/**
 * The packs side by side on the touchline. The finger scrolls them, natively; each one takes the light as it comes to
 * the middle, written straight to its style once a frame.
 */
export function Shelf({ items, index, onIndex, onPress, gone, packRef }: ShelfProps) {
  const reduce = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);
  const places = useRef<(HTMLElement | null)[]>([]);
  const frame = useRef(0);
  const stopped = useRef<ReturnType<typeof setTimeout>>();
  const latest = useRef({ index, onIndex, count: items.length });
  latest.current = { index, onIndex, count: items.length };

  const step = () => places.current[0]?.offsetWidth ?? 1;

  const draw = useCallback(() => {
    frame.current = 0;
    const el = scroller.current;
    if (!el) return;
    const at = el.scrollLeft / step();
    places.current.forEach((place, i) => {
      const pack = place?.firstElementChild as HTMLElement | null;
      if (!pack) return;
      const away = Math.max(-2, Math.min(2, i - at));
      const far = Math.min(1, Math.abs(away));
      pack.style.transform = far < 0.002 ? "" :
        `translateX(${(-away * CLOSER * 100).toFixed(2)}%) scale(${(1 - far * SMALLER).toFixed(4)}) rotateY(${(-away * TURNED).toFixed(2)}deg)`;
      (pack.lastElementChild as HTMLElement).style.opacity = (far * DARKER).toFixed(3);
    });
  }, []);

  const goTo = useCallback((i: number, smooth: boolean) => {
    scroller.current?.scrollTo({ left: i * step(), behavior: smooth ? "smooth" : "instant" });
  }, []);

  // In place before the first paint, and when the packs change under the finger's feet.
  const keys = items.map((i) => i.key).join();
  useLayoutEffect(() => {
    goTo(latest.current.index, false);
    draw();
  }, [keys, goTo, draw]);
  useEffect(() => {
    const onResize = () => goTo(latest.current.index, false);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(frame.current);
      clearTimeout(stopped.current);
    };
  }, [goTo]);

  /** The packs get layers of their own while they move: from the finger, ahead of the first step, to the stop. */
  const moves = () => {
    const el = scroller.current!;
    el.dataset.moving = "";
    clearTimeout(stopped.current);
    stopped.current = setTimeout(() => delete el.dataset.moving, STOPPED_MS);
  };
  const onScroll = () => {
    moves();
    frame.current ||= requestAnimationFrame(draw);
    const { index, onIndex, count } = latest.current;
    const near = Math.max(0, Math.min(count - 1, Math.round(scroller.current!.scrollLeft / step())));
    if (near === index) return;
    latest.current.index = near;
    sound.play("swap", { volume: 0.3, rate: 1.15 });
    haptic("selection");
    onIndex(near);
  };

  const press = (i: number) => {
    if (i === index) return onPress(items[i]!);
    goTo(i, !reduce);
  };

  return (
    <div ref={scroller} className="shelf" data-scroll-x="" onPointerDown={moves} onScroll={onScroll}>
      <div className="shelf-row">
        <span className="shelf-turf" aria-hidden="true" />
        {items.map((item, i) => (
          <div key={item.key} className="shelf-place" ref={(el) => void (places.current[i] = el)}>
            <div className="shelf-pack" data-gone={gone === item.key || undefined}>
              <span className="shelf-shadow" aria-hidden="true" />
              <PackView ref={i === index ? packRef : undefined} pack={item.def.id} live={i === index && gone === null} />
              <button
                type="button"
                className="shelf-hit"
                aria-label={item.def.name}
                aria-current={i === index || undefined}
                onClick={() => press(i)}
              />
              <img className="shelf-shade" src={packArt("shade")} alt="" draggable={false} />
            </div>
          </div>
        ))}
        <span className="shelf-blades" aria-hidden="true" />
      </div>
    </div>
  );
}
