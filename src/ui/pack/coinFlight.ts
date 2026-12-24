import { haptic } from "../../fx/haptics";
import { sound } from "../../fx/sound";

/** Coins in the air at once: past this, more of them is a blur, not more money. */
const MOST = 18;
const FLIGHT_MS = 520;
const STEP_MS = 45;

/**
 * The coins of the duplicates leave their tags for the counter, in arcs. Drawn over `stage` with the counter's own
 * coin; returns how long it takes, in milliseconds.
 */
export function flyCoins(stage: HTMLElement, tags: HTMLElement[], counter: HTMLElement): number {
  const glyph = counter.querySelector<SVGElement>(".coins-glyph");
  if (!glyph || tags.length === 0) return 0;
  const box = stage.getBoundingClientRect();
  const goal = glyph.getBoundingClientRect();
  const from = tags.map((t) => t.getBoundingClientRect());
  const each = Math.max(1, Math.min(4, Math.floor(MOST / tags.length)));
  const starts = Array.from({ length: each }, (_, wave) => from.slice(0, MOST).map((r, i) => ({ r, i, wave }))).flat().slice(0, MOST);
  starts.forEach(({ r, i, wave }, n) => {
    const coin = glyph.cloneNode(true) as SVGElement;
    coin.classList.add("coin-flying");
    // Off the side of the tag, never twice from the same point.
    const x = r.left - box.left + r.width * (0.25 + 0.5 * ((n * 0.37) % 1));
    const y = r.top - box.top + r.height / 2;
    coin.style.cssText = `left:${x}px;top:${y}px;width:${goal.width}px;height:${goal.height}px`;
    stage.appendChild(coin);
    const dx = goal.left - box.left - x;
    const dy = goal.top - box.top - y;
    const side = (i % 2 ? 1 : -1) * (18 + wave * 9);
    const flight = coin.animate(
      [
        { transform: "scale(0.4)", opacity: 0 },
        { transform: `translate(${side}px, 14px) scale(1.25)`, opacity: 1, offset: 0.2, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
        { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1 },
      ],
      { duration: FLIGHT_MS, delay: n * STEP_MS, fill: "both" },
    );
    flight.onfinish = () => {
      coin.remove();
      if (n % 3 === 0) sound.play("coin", { volume: 0.6 });
      if (n % 4 === 0) haptic("selection");
    };
  });
  return FLIGHT_MS + (starts.length - 1) * STEP_MS;
}
