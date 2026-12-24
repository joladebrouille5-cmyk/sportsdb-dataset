/**
 * The flag of the clues, in the wind: upright strips, each a little later than the one before in the same wave and
 * leaning as the wave does there, so that their edges join. Written by the timeline on plain drawings, all on the
 * flag's own layer: a layer for each strip costs more than everything else on the screen.
 */
export const STRIPS = 28;
/** In CSS pixels; the size is also in pack-opening.css. */
export const FLAG = { width: 224, height: 168, wave: 7 };

/** Seconds for a wave to pass, and how many of them the flag holds. */
const PERIOD = 1.3;
const WAVES = 0.9;
/** The fold in the shade follows the slope of the wave. */
const SHADE = 0.2;

/** `shade`: how dark the cloth is on the left and on the right of the strip, from 0 to 1. */
export interface Strip { y: number; skew: number; shade: [number, number] }

const TURN = 2 * Math.PI;
/** Where the wave is at `at`, from 0 (the pole) to 1 (the free end). */
const phase = (at: number, t: number) => TURN * (WAVES * at - t / PERIOD);

export function stripAt(i: number, t: number): Strip {
  const at = (i + 0.5) / STRIPS;
  const here = phase(at, t);
  // Held by its pole on the left: the wave grows towards the free end.
  const slack = 0.35 + at * 0.75;
  const slope = (FLAG.wave * (slack * TURN * WAVES * Math.cos(here) + 0.75 * Math.sin(here))) / FLAG.width;
  const shade = (x: number) => SHADE * (1 + Math.cos(phase(x, t) + 0.75));
  return {
    y: FLAG.wave * slack * Math.sin(here),
    skew: (Math.atan(slope) * 180) / Math.PI,
    shade: [shade(i / STRIPS), shade((i + 1) / STRIPS)],
  };
}

/** Puts the strips of a flag where they are `t` seconds after it came. */
export function wave(flag: HTMLElement, t: number): void {
  const strips = flag.children;
  for (let i = 0; i < strips.length; i++) {
    const { y, skew, shade } = stripAt(i, t);
    const strip = strips[i] as HTMLElement;
    strip.style.transform = `translateY(${y.toFixed(2)}px) skewY(${skew.toFixed(2)}deg)`;
    const [left, right] = shade.map((s) => `rgb(0 0 0 / ${s.toFixed(3)})`);
    (strip.firstChild as HTMLElement).style.backgroundImage = `linear-gradient(90deg, ${left}, ${right})`;
  }
}
