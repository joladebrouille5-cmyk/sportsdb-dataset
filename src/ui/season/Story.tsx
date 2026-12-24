/**
 * What fills the head of the screen while a ceremony holds it: above, the season told match by match; below, the
 * staircase of the ten divisions, where the club's crest climbs a step, falls one, or stays on its own.
 */
import type { Crest } from "../../club/crest";
import type { StandingRow } from "../../modes/season";
import { CrestView } from "../components/CrestView";
import "./story.css";

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

export function Record({ row }: { row: StandingRow }) {
  return (
    <div className="end-record end-extra">
      <ol aria-label="Les résultats de la saison">
        {row.form.map((r, i) => <li key={i} className="display" data-result={r}>{r}</li>)}
      </ol>
      <p>
        {plural(row.w, "victoire")}, {plural(row.d, "nul")}, {plural(row.l, "défaite")} · <b>{plural(row.pts, "point")}</b>
      </p>
    </div>
  );
}

export function Stairs({ from, to, crest }: { from: number; to: number; crest: Crest }) {
  return (
    <ol className="end-stairs end-extra" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => 10 - i).map((d) => (
        // The higher the division, the higher the step.
        <li key={d} style={{ height: `${28 + (10 - d) * 8}%` }} data-here={d === to || undefined} data-from={d === from || undefined}>
          <b className="display">{d}</b>
          {d === to && (
            <span className="end-marker">
              <CrestView crest={crest} size={28} />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
