import type { SeasonState } from "../../modes/season";
import { ROUNDS } from "../../modes/season";
import { DivisionBadge } from "./DivisionBadge";

/** The division and the season, and its ten rounds as ten marks: won, drawn, lost, to come. */
export function SeasonHead({ season }: { season: SeasonState }) {
  const results = season.fixtures
    .filter((f) => f.score && (f.home === "user" || f.away === "user"))
    .sort((a, b) => a.round - b.round)
    .map((f) => {
      const [us, them] = f.home === "user" ? f.score! : [f.score![1], f.score![0]];
      return us > them ? "V" : us < them ? "D" : "N";
    });
  return (
    <header className="season-head">
      <DivisionBadge division={season.division} />
      <div className="season-title">
        <h1 className="display">Division {season.division}</h1>
        <p>
          Saison {season.number}
          <span className="sr-only">, {results.length} journées jouées sur {ROUNDS}</span>
        </p>
      </div>
      <div className="season-run" aria-hidden="true">
        {Array.from({ length: ROUNDS }, (_, i) => <i key={i} data-result={results[i]} data-next={i === results.length || undefined} />)}
      </div>
    </header>
  );
}
