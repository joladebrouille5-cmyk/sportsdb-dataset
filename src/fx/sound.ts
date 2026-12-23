import { Howl } from "howler";
// Written by scripts/sounds/build.py, as { name: [start ms, duration ms] }: the effects in the sprite, and the loop
// inside each ambience file.
import loopMap from "../../public/audio/ambiences.json";
import spriteMap from "../../public/audio/sfx.json";

export type Sfx = "tap" | "confirm" | "back" | "error" | "coin" | "swap" | "card_flip" | "pack_shake" | "foil_cut"
  | "pack_burst" | "riser" | "reveal_impact" | "sparkle" | "whistle" | "whistle_end" | "goal_roar" | "chance_ooh" | "levelup";
export type Ambience = "menu" | "stadium" | "tunnel";

/** Plays named sounds: one-shot effects from the sprite, looping ambiences. Volumes are gains from 0 to 1. */
export interface AudioBackend {
  load(): Promise<void>;
  play(id: string, volume: number, rate: number): void;
  /** Starts the loop if it is not playing, then fades it to `volume`. */
  loop(id: string, volume: number, fadeMs: number): void;
  /** Fades a playing loop; a loop faded to 0 is paused. */
  fade(id: string, to: number, ms: number): void;
  stopAll(): void;
}

export interface SoundApi {
  unlock(): void;
  play(s: Sfx, o?: { volume?: number; rate?: number }): void;
  ambience(a: Ambience | null, fadeMs?: number): void;
  /** The crowd rises (level > 1) or settles back (level 1), relative to the set ambience volume. */
  swell(level: number, ms: number): void;
  setVolumes(v: { sfx: number; ambience: number }): void;
  suspend(): void;
  resume(): void;
}

/** Highest crowd swell, as a multiple of the set ambience volume. */
const SWELL_MAX = 1.6;
const CROSSFADE_MS = 1000;
const VOLUME_RAMP_MS = 150;
/** Short sounds heard many times in a row get a slight pitch change each time (±3 %), like a real gesture. */
const VARIED: ReadonlySet<Sfx> = new Set<Sfx>(["tap", "back", "swap", "coin", "card_flip"]);

let warned = false;
/** Sound is never worth a broken screen: the first failure is reported once, the rest stay silent. */
function warnOnce(message: string, e?: unknown): void {
  if (warned) return;
  warned = true;
  console.warn(message, e);
}

const clamp = (x: number, lo: number, hi: number) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo);

export function createSound(backend: AudioBackend): SoundApi {
  let unlocked = false;
  let suspended = false;
  let volumes = { sfx: 1, ambience: 1 };
  let current: Ambience | null = null;
  let swellLevel = 1;

  const live = () => unlocked && !suspended;
  // The swell's headroom is kept inside the backend's 0–1 range: the normal level is the set volume / 1.6.
  const ambienceGain = () => (volumes.ambience / SWELL_MAX) * swellLevel;
  const safely = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      warnOnce("Son indisponible.", e);
    }
  };
  const startCurrent = (fadeMs: number) => {
    const a = current;
    if (a && volumes.ambience > 0) safely(() => backend.loop(a, ambienceGain(), fadeMs));
  };

  return {
    unlock() {
      if (unlocked) return;
      unlocked = true;
      safely(() => void backend.load().catch((e: unknown) => warnOnce("Effets sonores indisponibles.", e)));
      if (!suspended) startCurrent(CROSSFADE_MS);
    },
    play(s, o = {}) {
      const volume = clamp(volumes.sfx * (o.volume ?? 1), 0, 1);
      if (!live() || volume === 0) return;
      const rate = o.rate ?? (VARIED.has(s) ? 1 + (Math.random() - 0.5) * 0.06 : 1);
      safely(() => backend.play(s, volume, rate));
    },
    ambience(a, fadeMs = CROSSFADE_MS) {
      if (a === current) return;
      const previous = current;
      current = a;
      swellLevel = 1;
      if (!live()) return;
      if (previous) safely(() => backend.fade(previous, 0, fadeMs));
      startCurrent(fadeMs);
    },
    swell(level, ms) {
      swellLevel = clamp(level, 0, SWELL_MAX);
      const a = current;
      if (live() && a && volumes.ambience > 0) safely(() => backend.fade(a, ambienceGain(), ms));
    },
    setVolumes(v) {
      volumes = { sfx: clamp(v.sfx, 0, 1), ambience: clamp(v.ambience, 0, 1) };
      const a = current;
      if (!live() || !a) return;
      if (volumes.ambience > 0) startCurrent(VOLUME_RAMP_MS);
      else safely(() => backend.fade(a, 0, VOLUME_RAMP_MS));
    },
    suspend() {
      suspended = true;
      safely(() => backend.stopAll());
    },
    resume() {
      if (!suspended) return;
      suspended = false;
      if (unlocked) startCurrent(CROSSFADE_MS);
    },
  };
}

const AUDIO_DIR = "audio/";
const sources = (name: string) => [`${AUDIO_DIR}${name}.webm`, `${AUDIO_DIR}${name}.mp3`];

/** Sets a sound's gain, fading unless it is already there (Howler never ends a fade whose ends are equal). */
function ramp(howl: Howl, id: number, to: number, ms: number): void {
  const from = howl.volume(id) as number;
  if (ms <= 0 || Math.abs(from - to) < 0.01) howl.volume(to, id);
  else howl.fade(from, to, ms, id);
}

interface Loop { howl: Howl; id: number | null; pause?: ReturnType<typeof setTimeout> }

type Spans = Record<string, [number, number]>;

/**
 * Howler backend: one sprite for the effects, one lazily loaded Howl per ambience (gapless Web Audio loops).
 * The maps are bundled so that the first Howl is made inside the first touch: Howler then unlocks the audio on
 * that same touch instead of waiting for the next one.
 */
function howlerBackend(sprite: Spans, loopSpans: Spans): AudioBackend {
  let effects: Howl | null = null;
  let loading: Promise<void> | null = null;
  const loops = new Map<string, Loop>();

  const loopOf = (name: string): Loop | null => {
    const span = loopSpans[name];
    if (!span) return null;
    let l = loops.get(name);
    if (!l) {
      const howl = new Howl({
        src: sources(name),
        // In the file the loop sits between a copy of its last second and of its first 100 ms (see build.py):
        // the audio on both sides of the loop points is the same, so a decoder that shifts it by a few samples
        // (Chrome does with WebM) cannot make the loop click.
        sprite: { loop: [...span, true] },
        volume: 0,
        onloaderror: (_id, e) => warnOnce(`Ambiance « ${name} » illisible.`, e),
      });
      l = { howl, id: null };
      loops.set(name, l);
    }
    return l;
  };

  return {
    load() {
      loading ??= new Promise<void>((resolve, reject) => {
        effects = new Howl({
          src: sources("sfx"),
          sprite,
          onload: () => resolve(),
          onloaderror: (_id, e) => reject(new Error(`Effets sonores illisibles : ${String(e)}`)),
        });
      });
      return loading;
    },
    play(name, volume, rate) {
      // An unknown name would make Howler throw later, inside its load queue.
      if (!effects || !(name in sprite)) return;
      const id = effects.play(name);
      effects.volume(volume, id);
      if (rate !== 1) effects.rate(rate, id);
    },
    loop(name, volume, fadeMs) {
      const l = loopOf(name);
      if (!l) return;
      clearTimeout(l.pause);
      if (l.id === null || !l.howl.playing(l.id)) {
        // A paused loop picks up where it stopped; a stopped one starts over. Either way it comes in from silence.
        l.id = l.id === null ? l.howl.play("loop") : l.howl.play(l.id);
        l.howl.volume(0, l.id);
      }
      ramp(l.howl, l.id, volume, fadeMs);
    },
    fade(name, to, ms) {
      const l = loops.get(name);
      if (!l || l.id === null) return;
      const { howl, id } = l;
      clearTimeout(l.pause);
      ramp(howl, id, to, ms);
      // Paused once silent, so a faded-out ambience costs nothing. Not tied to Howler's "fade" event, which
      // also fires when a newer fade interrupts this one.
      if (to === 0) l.pause = setTimeout(() => howl.pause(id), Math.max(0, ms) + 50);
    },
    stopAll() {
      effects?.stop();
      for (const l of loops.values()) {
        clearTimeout(l.pause);
        l.howl.stop();
      }
    },
  };
}

/** JSON arrays come in as number[]; Howler wants [start, duration] pairs. */
const spans = (map: Record<string, number[]>): Spans =>
  Object.fromEntries(
    Object.entries(map).map(([name, [start = 0, length = 0]]): [string, [number, number]] => [name, [start, length]]),
  );

export const sound: SoundApi = createSound(howlerBackend(spans(spriteMap), spans(loopMap)));
