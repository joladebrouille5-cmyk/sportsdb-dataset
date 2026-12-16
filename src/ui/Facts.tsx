import type { Card } from "../game/types";

/** "Pourquoi 94 ?": the real-world record the note was computed from (pipeline/ratings.py). */
export function Facts({ c, compact }: { c: Card; compact?: boolean }) {
  if (!c.facts?.length) return null;
  return (
    <div className={`facts ${compact ? "compact" : ""}`}>
      <p className="facts-h">
        Pourquoi {c.note} ? <small>palmarès réel</small>
      </p>
      <ul>
        {c.facts.map((f, i) => (
          <li key={`${i}-${f}`}>{f}</li>
        ))}
      </ul>
    </div>
  );
}
