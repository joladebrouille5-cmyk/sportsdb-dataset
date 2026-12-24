import type { Crest } from "../../club/crest";
import type { Fixture, SeasonState } from "../../modes/season";
import { CrestView } from "../components/CrestView";
import type { TableClub } from "../match/Table";
import "./rounds.css";

const RESULTS = { V: "Victoire", N: "Nul", D: "Défaite" } as const;
const resultOf = (ours: number, theirs: number) => (ours > theirs ? "V" : ours < theirs ? "D" : "N");

/**
 * The player's matches, round by round: those played with their score, the latest first, then those to come after the
 * next one.
 */
export function Rounds({ season, clubs }: { season: SeasonState; clubs: Record<string, TableClub> }) {
  const mine = season.fixtures.filter((f) => f.home === "user" || f.away === "user").sort((a, b) => a.round - b.round);
  const played = mine.filter((f) => f.score).reverse();
  // The first one unplayed is shown at the head of the screen.
  const later = mine.filter((f) => !f.score).slice(1);
  return (
    <div className="rounds">
      {played.length > 0 && <List title="Résultats" fixtures={played} clubs={clubs} />}
      {later.length > 0 && <List title="Calendrier" fixtures={later} clubs={clubs} />}
    </div>
  );
}

function List({ title, fixtures, clubs }: { title: string; fixtures: Fixture[]; clubs: Record<string, TableClub> }) {
  return (
    <section aria-label={title}>
      <h2 className="rounds-title display">{title}</h2>
      <ol>
        {fixtures.map((f) => {
          const home = f.home === "user";
          const rival = clubs[home ? f.away : f.home]!;
          const [us, them] = f.score ? (home ? f.score : [f.score[1], f.score[0]]) : [];
          const result = f.score ? resultOf(us!, them!) : undefined;
          const crest = (c: Crest) => <CrestView crest={c} size={24} />;
          return (
            <li key={f.round} className="round" data-result={result}>
              <span className="round-number display">J{f.round}</span>
              {crest(clubs[f.home]!.crest)}
              {f.score ? (
                <b className="round-score display">{f.score[0]}<i>–</i>{f.score[1]}</b>
              ) : (
                <i className="round-score round-to-come">–</i>
              )}
              {crest(clubs[f.away]!.crest)}
              <span className="round-rival">
                <span className="display display-line">{rival.name}</span>
                <small>{home ? "À domicile" : "À l’extérieur"}</small>
              </span>
              {result && <span className="round-result display">{RESULTS[result]}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
