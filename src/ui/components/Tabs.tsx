import { motion } from "motion/react";
import { haptic } from "../../fx/haptics";
import { spring } from "../../fx/motion";
import { sound } from "../../fx/sound";
import "./components.css";

export interface TabsProps<T extends string> {
  /** What the tabs choose between, for screen readers. */
  label: string;
  /** Each tab's id and its word. */
  tabs: readonly (readonly [T, string])[];
  current: T;
  onChoose: (tab: T) => void;
  /** Placement only. */
  className?: string;
}

/** The pages of a screen, side by side: the marker slides under the one in view. */
export function Tabs<T extends string>({ label, tabs, current, onChoose, className }: TabsProps<T>) {
  return (
    <div className={className ? `tabs ${className}` : "tabs"} role="tablist" aria-label={label}>
      {tabs.map(([id, word]) => (
        <button
          key={id} type="button" role="tab" aria-selected={current === id} className="tabs-tab"
          onClick={() => {
            if (current === id) return;
            sound.play("swap", { volume: 0.6 });
            haptic("selection");
            onChoose(id);
          }}
        >
          {word}
          {current === id && <motion.i layoutId={`tabs-${label}`} className="tabs-on" transition={spring.ui} />}
        </button>
      ))}
    </div>
  );
}
