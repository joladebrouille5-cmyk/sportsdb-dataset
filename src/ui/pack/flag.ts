/**
 * The flag of the clues, in the wind: upright strips, each a little later than the one before in the same wave and
 * leaning as the wave does there, so that their edges join. Written by the timeline on plain drawings, all on the
 * flag's own layer: a layer for each strip costs more than everything else on the screen.
 */
export const STRIPS = 28;
/** In CSS pixels; the size is also in pack-opening.css. */
export const FLAG = { width: 224, wave: 7 };

/** Seconds for a wave to pass, and how many of them the flag holds. */
const PERIOD = 1.3;
const WAVES = 0.9;
/** The fold in the shade follows the slope of the wave. */
const SHADE = 0.2;

export interface Strip { y: number; skew: number; shade: number }

export function stripAt(i: number, t: number): Strip {
  const at = (i + 0.5) / STRIPS;
  const turn = 2 * Math.PI;
  const phase = turn * (WAVES * at - t / PERIOD);
  // Held by its pole on the left: the wave grows towards the free end.
  const slack = 0.35 + at * 0.75;
  const y = FLAG.wave * slack * Math.sin(phase);
  const slope = (FLAG.wave * (slack * turn * WAVES * Math.cos(phase) + 0.75 * Math.sin(phase))) / FLAG.width;
  return { y, skew: (Math.atan(slope) * 180) / Math.PI, shade: SHADE * (1 + Math.cos(phase + 0.75)) };
}

/** Puts the strips of a flag where they are `t` seconds after it came. */
export function wave(flag: HTMLElement, t: number): void {
  const strips = flag.children;
  for (let i = 0; i < strips.length; i++) {
    const { y, skew, shade } = stripAt(i, t);
    const strip = strips[i] as HTMLElement;
    strip.style.transform = `translateY(${y.toFixed(2)}px) skewY(${skew.toFixed(2)}deg)`;
    (strip.firstChild as HTMLElement).style.opacity = shade.toFixed(3);
  }
}
