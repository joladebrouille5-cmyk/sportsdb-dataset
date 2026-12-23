/**
 * A pack goes from the store to its opening, and back, without a cut: the one touched is lifted off its screen, stays
 * in the air above both while they change, and lands on the pack of the next one.
 */

const LIFT_MS = 220;
const FLIGHT_MS = 480;
const FLIGHT = "cubic-bezier(0.3, 0.05, 0.2, 1)";
/** The next screen never came: the pack is put away. */
const LOST_MS = 4000;

interface Airborne { ghost: HTMLElement; width: number; left: number; top: number; timer: ReturnType<typeof setTimeout> }
let airborne: Airborne | null = null;

/** True while a pack is in the air: the screen it goes to keeps its own out of sight until it lands. */
export const packAirborne = (): boolean => airborne !== null;

function putAway(): void {
  if (!airborne) return;
  clearTimeout(airborne.timer);
  airborne.ghost.remove();
  airborne = null;
}

/** Takes `pack` (a PackView) off its screen; the caller hides it there. */
export function liftPack(pack: HTMLElement): void {
  const shell = pack.closest<HTMLElement>(".shell");
  if (!shell) return;
  putAway();
  const from = pack.getBoundingClientRect();
  const box = shell.getBoundingClientRect();
  const ghost = pack.cloneNode(true) as HTMLElement;
  // It holds still in the air: the turn it was in would jump back to its start in the copy.
  ghost.removeAttribute("data-live");
  ghost.setAttribute("aria-hidden", "true");
  const left = from.left - box.left;
  const top = from.top - box.top;
  ghost.style.cssText =
    `position:absolute;left:${left}px;top:${top}px;width:${from.width}px;visibility:visible;` +
    "transform-origin:0 0;z-index:6;pointer-events:none;will-change:transform";
  shell.appendChild(ghost);
  ghost.animate([{ transform: "none" }, { transform: `translate(${-from.width * 0.02}px, -16px) scale(1.04)` }], {
    duration: LIFT_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "forwards",
  });
  airborne = { ghost, width: from.width, left, top, timer: setTimeout(putAway, LOST_MS) };
}

/** Where an element stands in its screen, whatever the transform its screen enters with. */
function placeIn(el: HTMLElement): { left: number; top: number } {
  let left = 0;
  let top = 0;
  for (let at: HTMLElement | null = el; at && !at.classList.contains("screen"); at = at.offsetParent as HTMLElement | null) {
    left += at.offsetLeft - (at === el ? 0 : at.scrollLeft);
    top += at.offsetTop - (at === el ? 0 : at.scrollTop);
  }
  return { left, top };
}

/** Lands the pack in the air on `pack`; `landed` is called as it touches down, for the caller to show its own. */
export function landPack(pack: HTMLElement, landed: () => void): void {
  const flight = airborne;
  if (!flight) return landed();
  clearTimeout(flight.timer);
  const { left, top } = placeIn(pack);
  const scale = pack.offsetWidth / flight.width;
  const now = getComputedStyle(flight.ghost).transform;
  flight.ghost.animate(
    [{ transform: now }, { transform: `translate(${left - flight.left}px, ${top - flight.top}px) scale(${scale})` }],
    { duration: FLIGHT_MS, easing: FLIGHT, fill: "forwards" },
  );
  // A timer rather than the end of the animation: a page in the background plays none.
  flight.timer = setTimeout(() => {
    landed();
    // Its own is drawn first: one frame with both, never one with none.
    requestAnimationFrame(() => requestAnimationFrame(() => flight === airborne && putAway()));
  }, FLIGHT_MS);
}
