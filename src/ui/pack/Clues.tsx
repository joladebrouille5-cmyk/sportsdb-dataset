import type { CSSProperties } from "react";
import type { Card } from "../../data/catalog";
import { imageCap } from "../components/CardView";
import { ClubBadge } from "../components/ClubBadge";
import { flagUrl } from "../components/Flag";

/** Also in pack-opening.css: the width of the flag in strips. */
const STRIPS = 24;
const BADGE_FILE = 160;
const BADGE_MAX = 104;

/**
 * What the light gives away before the best card turns over, one thing at a time and nothing written: the flag of the
 * nation in the wind, the club's badge on a chalk circle, the rating that climbs.
 */
export function Clues({ card }: { card: Card }) {
  const size = Math.min(BADGE_MAX, imageCap(BADGE_FILE, window.devicePixelRatio || 1));
  const flag = flagUrl(card.nation);
  return (
    <div className="op-clues" aria-hidden="true">
      <div className="op-clue op-flag" data-op="flag">
        {Array.from({ length: STRIPS }, (_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 100) / STRIPS}%`,
              width: `calc(${100 / STRIPS}% + 0.6px)`,
              backgroundImage: flag && `url("${flag}")`,
              backgroundPosition: `${(i * 100) / (STRIPS - 1)}% 0`,
              "--at": i / STRIPS,
            } as CSSProperties}
          />
        ))}
      </div>
      <div className="op-clue op-badge" data-op="badge">
        <svg viewBox="0 0 200 200">
          <g transform="rotate(-90 100 100)">
            <circle data-op="chalk" cx="100" cy="100" r="92" pathLength="1" />
          </g>
        </svg>
        <ClubBadge id={card.club} size={size} />
      </div>
      <p className="op-clue op-note display note-gold" data-op="note">
        {card.note}
      </p>
    </div>
  );
}
