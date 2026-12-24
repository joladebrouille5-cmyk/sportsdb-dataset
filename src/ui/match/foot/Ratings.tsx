import { Fragment, type CSSProperties } from "react";
import type { PlayerLine, Report } from "./report";
import "./ratings.css";

const decimal = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const outOfTen = (rating: number): string => decimal.format(rating);

/** The ratings of the two teams in one list: the names outside, the figures face to face in the middle. */
export function Ratings({ teams, names, star }: { teams: Report["teams"]; names: [string, string]; star: { id: string; side: 0 | 1 } }) {
  // The same rows on both sides: the figures face each other to the last substitute.
  const subs = Math.max(...teams.map((lines) => lines.filter((l) => l.sub).length));
  return (
    <div className="ratings" style={{ "--subs": subs } as CSSProperties} data-subs={subs > 0 || undefined}>
      {teams.map((lines, side) => (
        <ol key={side} className="ratings-team" data-side={side} aria-label={`Notes, ${names[side]}`}>
          {lines.map((line, i) => (
            <Fragment key={line.card.id}>
              {line.sub && !lines[i - 1]!.sub && <li className="ratings-gap" aria-hidden="true" />}
              <Line line={line} order={i} star={star.side === side && star.id === line.card.id} />
            </Fragment>
          ))}
        </ol>
      ))}
    </div>
  );
}

function Line({ line: { card, rating, goals, own, assists, shown, sub }, order, star }: { line: PlayerLine; order: number; star: boolean }) {
  const said = [
    goals && `${goals} but${goals > 1 ? "s" : ""}`, own && "but contre son camp", assists && `${assists} passe${assists > 1 ? "s" : ""} décisive${assists > 1 ? "s" : ""}`,
    shown && `carton ${shown}`, sub && "entré en jeu",
  ].filter(Boolean);
  return (
    <li className="ratings-line" data-star={star || undefined} data-sub={sub || undefined} style={{ "--i": order } as CSSProperties}>
      <span className="ratings-name display display-line" data-long={card.short.length > 13 || undefined}>{card.short}</span>
      <span className="ratings-marks" aria-hidden="true">
        {shown && <i className="ratings-card" data-color={shown} />}
        {Array.from({ length: goals + own }, (_, i) => <Ball key={i} own={i >= goals} />)}
      </span>
      <b className={`ratings-note display${star ? " note-gold" : ""}`} data-low={rating < 5.5 || undefined}>{outOfTen(rating)}</b>
      {said.length > 0 && <span className="sr-only">{said.join(", ")}</span>}
    </li>
  );
}

const Ball = ({ own }: { own: boolean }) => (
  <svg className="ratings-ball" data-own={own || undefined} viewBox="0 0 12 12">
    <circle cx="6" cy="6" r="5.4" />
    <path d="M6 3.4 8.5 5.2 7.5 8.1H4.5L3.5 5.2Z" />
  </svg>
);
