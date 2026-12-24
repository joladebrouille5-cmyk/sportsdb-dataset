/**
 * The cup of a title: an object that is won, drawn flat as the crests are, its ribbons in the club's colours and the
 * season on its plinth.
 */
import type { SideColours } from "../match/colours";
import "./story.css";

export function Cup({ season, colours }: { season: number; colours: SideColours }) {
  return (
    <div className="end-cup end-extra" role="img" aria-label={`La coupe de la saison ${season}`}>
      <svg viewBox="0 0 160 184" width="160" height="184" aria-hidden="true">
        {/* The ribbons, tied to the handles. */}
        <path d="M30 34 20 112l11-8 7 11 6-76Z" fill={colours.main} />
        <path d="m34 36-3 68 7 11 6-76Z" fill={colours.trim} />
        <path d="m130 34 10 78-11-8-7 11-6-76Z" fill={colours.main} />
        <path d="m126 36 3 68-7 11-6-76Z" fill={colours.trim} />
        <path d="M46 22H24c0 30 12 47 34 52" fill="none" stroke="var(--gold-2)" strokeWidth="9" />
        <path d="M114 22h22c0 30-12 47-34 52" fill="none" stroke="var(--gold-3)" strokeWidth="9" />
        <path d="M42 10h76v44c0 28-16 45-38 49-22-4-38-21-38-49Z" fill="var(--gold-2)" />
        <path d="M80 10h38v44c0 28-16 45-38 49Z" fill="var(--gold-3)" />
        <path d="M52 16h9v40c0 13 3 23 9 31-11-8-18-19-18-33Z" fill="var(--gold-1)" />
        <rect x="37" y="4" width="86" height="11" fill="var(--gold-1)" />
        <path d="M72 100h16l-4 28h-8Z" fill="var(--gold-2)" />
        <path d="M80 100h8l-4 28h-4Z" fill="var(--gold-3)" />
        <path d="M56 128h48l8 16H48Z" fill="var(--gold-2)" />
        <path d="M46 144h68l8 38H38Z" fill="var(--ink-2)" stroke="var(--ivory-3)" strokeWidth="1.5" />
        <rect x="52" y="153" width="56" height="20" fill="var(--gold-1)" />
        <text x="80" y="167.5" fontSize="13" fill="var(--ink)">Saison {season}</text>
      </svg>
    </div>
  );
}
