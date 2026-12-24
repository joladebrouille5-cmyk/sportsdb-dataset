/** The controls of the settings: a level, a switch, the match speed, and a line that leads somewhere. */
import { motion } from "motion/react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { haptic } from "../../fx/haptics";
import { spring } from "../../fx/motion";
import { sound } from "../../fx/sound";
import { usePressed } from "../components/Button";

const SEGMENTS = 16;

export interface LevelProps {
  label: string;
  /** From 0 to 1. */
  value: number;
  onChange(value: number): void;
  /** The finger has let go: the moment to let the level be heard. */
  onRelease(): void;
}

/** A volume on the meter of a mixing desk: segments leaning like the cuts, lit up to the level. */
export function Level({ label, value, onChange, onRelease }: LevelProps) {
  const input = useRef<HTMLInputElement>(null);
  const release = useRef(onRelease);
  release.current = onRelease;
  // The browser's own « change » comes once, at the release; React's onChange comes at every step.
  useEffect(() => {
    const el = input.current!;
    const done = () => {
      release.current();
      haptic("selection");
    };
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, []);
  const percent = Math.round(value * 100);
  return (
    <label className="set-level">
      <span className="set-name">{label}</span>
      <b className="set-figure display num">{percent}</b>
      <span className="set-meter">
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <i key={i} data-lit={(i + 0.5) / SEGMENTS < value || undefined} style={{ "--i": i } as CSSProperties} aria-hidden="true" />
        ))}
        <input
          ref={input}
          type="range"
          min={0}
          max={100}
          step={5}
          value={percent}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value) / 100)}
        />
      </span>
    </label>
  );
}

export interface SwitchProps {
  label: string;
  on: boolean;
  /** Said under the name, when the switch has something to add. */
  note?: string;
  /** Decided elsewhere: shown, not changed here. */
  locked?: boolean;
  onChange(on: boolean): void;
}

export function Switch({ label, on, note, locked = false, onChange }: SwitchProps) {
  const pressed = usePressed(!locked);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-disabled={locked || undefined}
      className="set-line"
      onClick={() => {
        if (locked) {
          sound.play("error");
          haptic("warning");
          return;
        }
        sound.play("swap", { volume: 0.6, rate: on ? 0.9 : 1.1 });
        onChange(!on);
      }}
      {...pressed}
    >
      <span className="set-words">
        <span className="set-name">{label}</span>
        {note && <small>{note}</small>}
      </span>
      <span className="set-switch cut" aria-hidden="true">
        <motion.i className="cut" layout transition={spring.ui} />
      </span>
    </button>
  );
}

export function Speeds({ value, onChange }: { value: 1 | 2; onChange(v: 1 | 2): void }) {
  return (
    <div className="set-line">
      <span className="set-name" id="set-speed">Vitesse des matchs</span>
      <span className="set-speeds" role="group" aria-labelledby="set-speed">
        {([1, 2] as const).map((n) => (
          <button
            key={n}
            type="button"
            className="display"
            aria-pressed={value === n}
            onClick={() => {
              sound.play("tap", { rate: n === 2 ? 1.15 : 1 });
              haptic("selection");
              if (n !== value) onChange(n);
            }}
          >
            {value === n && <motion.i layoutId="set-speed-on" transition={spring.ui} />}
            <span>×{n}</span>
          </button>
        ))}
      </span>
    </div>
  );
}

/** A line that opens something. */
export function Entry({ children, note, tone, onPress }: { children: ReactNode; note?: string; tone?: "danger"; onPress(): void }) {
  const pressed = usePressed();
  return (
    <button
      type="button"
      className="set-line set-entry"
      data-tone={tone}
      onClick={() => {
        sound.play("tap");
        haptic("light");
        onPress();
      }}
      {...pressed}
    >
      <span className="set-words">
        <span className="set-name">{children}</span>
        {note && <small>{note}</small>}
      </span>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </button>
  );
}
