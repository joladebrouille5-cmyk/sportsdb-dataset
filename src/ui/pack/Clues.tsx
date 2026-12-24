import type { Card } from "../../data/catalog";
import { imageCap } from "../components/CardView";
import { ClubBadge } from "../components/ClubBadge";
import { flagUrl } from "../components/Flag";
import { FLAG, STRIPS } from "./flag";

const STRIP = FLAG.width / STRIPS;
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
              left: i * STRIP,
              // A hair wider than its place: the next one covers the joint.
              width: STRIP + (i < STRIPS - 1 ? 0.6 : 0),
              backgroundImage: flag && `url("${flag}")`,
              // At its own proportions exactly: a flag drawn wider would keep them, and leave a gap on its sides.
              backgroundSize: `${FLAG.width}px ${FLAG.height}px`,
              backgroundPosition: `${-i * STRIP}px 0`,
            }}
          >
            <b />
          </i>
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
