/**
 * Cards that change places are seen to travel. Before a change, `take()` notes where every `[data-flight]` element
 * stands; once the change is drawn, each one starts from there and flies to its new place. A card that was not there
 * drops onto its place, one that is gone lifts off. A change asked for during a flight starts from mid-air.
 */
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/** A flight, in milliseconds, and the landing with its small bounce. */
const FLIGHT = 460;
const LANDING = "cubic-bezier(0.3, 1.2, 0.4, 1)";

export interface FlightPlan {
  /** Wait before the first card leaves, in milliseconds. */
  delay?: number;
  /** Cards that leave one after another, in this order, `step` milliseconds apart. */
  order?: string[];
  step?: number;
}

interface Taken { plan: FlightPlan; from: Map<string, { rect: DOMRect; node: HTMLElement; bench: boolean }> }

const elements = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-flight]")];
const onBench = (node: HTMLElement) => node.closest(".squad-bench") !== null;

/**
 * A copy of a card laid over the whole screen (`box`), where `rect` says: the pitch and the bench each keep their
 * cards under the other's, so a card that goes from one to the other, or leaves, travels above both.
 */
function ghostOf(root: HTMLElement, box: DOMRect, node: HTMLElement, rect: DOMRect): HTMLElement {
  const ghost = node.cloneNode(true) as HTMLElement;
  ghost.removeAttribute("data-flight");
  ghost.removeAttribute("data-slot");
  ghost.setAttribute("aria-hidden", "true");
  ghost.style.cssText =
    `position:absolute;left:${rect.left - box.left}px;top:${rect.top - box.top}px;width:${rect.width}px;` +
    `height:${rect.height}px;translate:none;transform-origin:0 0;z-index:6;pointer-events:none;--mini:${rect.width}px`;
  root.appendChild(ghost);
  return ghost;
}

/** `change` is what was drawn: its flights are played when it is replaced. */
export function useFlights(root: RefObject<HTMLElement>, change: unknown, reduce: boolean) {
  const taken = useRef<Taken | null>(null);
  /** The copies in the air in place of a card, by card. */
  const airborne = useRef(new Map<string, { ghost: HTMLElement; node: HTMLElement }>());
  /** The flights under way, and the cards raised for theirs: put down by the next change. */
  const running = useRef<{ animation: Animation; node: HTMLElement }[]>([]);

  const take = useCallback(
    (plan: FlightPlan = {}) => {
      const el = root.current;
      if (!el || reduce) return;
      const from = elements(el).map((node) => {
        const id = node.dataset.flight!;
        // Mid-air, a card is where its copy is.
        const seen = airborne.current.get(id)?.ghost ?? node;
        return [id, { rect: seen.getBoundingClientRect(), node, bench: onBench(node) }] as const;
      });
      taken.current = { plan, from: new Map(from) };
    },
    [root, reduce],
  );

  useLayoutEffect(() => {
    const was = taken.current;
    const el = root.current;
    taken.current = null;
    if (!was || !el) return;
    const { delay = 0, order = [], step = 0 } = was.plan;
    // Everything is put down, then everything is measured, then everything is set in motion: one layout in all.
    for (const { animation, node } of running.current.splice(0)) {
      animation.cancel();
      node.style.zIndex = "";
    }
    for (const { ghost, node } of airborne.current.values()) {
      ghost.remove();
      node.style.visibility = "";
    }
    airborne.current.clear();
    const box = el.getBoundingClientRect();
    const landing = elements(el).map((node) => ({ node, now: node.getBoundingClientRect() }));
    for (const { node, now } of landing) {
      const id = node.dataset.flight!;
      const start = was.from.get(id);
      was.from.delete(id);
      const wait = delay + Math.max(0, order.indexOf(id)) * step;
      const timing: KeyframeAnimationOptions = { duration: FLIGHT, delay: wait, easing: LANDING, fill: "backwards" };
      if (!start) {
        const drop = node.animate(
          [{ transform: "translateY(-22px) scale(1.3)", opacity: 0 }, { transform: "none", opacity: 1 }],
          timing,
        );
        running.current.push({ animation: drop, node });
        continue;
      }
      const dx = start.rect.left - now.left;
      const dy = start.rect.top - now.top;
      const scale = now.width ? start.rect.width / now.width : 1;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(scale - 1) < 0.01) continue;
      const frames: Keyframe[] = [
        { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        // Lifted off the grass half-way.
        { transform: `translate(${dx / 2}px, ${dy / 2}px) scale(${((scale + 1) / 2) * 1.12})`, offset: 0.45 },
        { transform: "none" },
      ];
      if (start.bench === onBench(node)) {
        // Above the cards it passes over, until it lands.
        node.style.zIndex = "4";
        const flight = node.animate(frames, timing);
        flight.onfinish = () => (node.style.zIndex = "");
        running.current.push({ animation: flight, node });
        continue;
      }
      const ghost = ghostOf(el, box, node, now);
      node.style.visibility = "hidden";
      airborne.current.set(id, { ghost, node });
      ghost.animate(frames, timing).onfinish = () => {
        ghost.remove();
        node.style.visibility = "";
        airborne.current.delete(id);
      };
    }
    // Those that left the team.
    for (const { rect, node } of was.from.values()) {
      const ghost = ghostOf(el, box, node, rect);
      ghost.animate(
        [{ transform: "none", opacity: 1 }, { transform: "translateY(-26px) scale(0.8)", opacity: 0 }],
        { duration: 320, delay, easing: "ease-in", fill: "both" },
      ).onfinish = () => ghost.remove();
    }
  }, [change]);

  return take;
}
