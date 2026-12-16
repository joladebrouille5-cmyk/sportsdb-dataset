import type { Card, StatKey } from "../game/types";
import { STAT_NAMES } from "../game/constants";
import { specialty } from "../game/match";

/**
 * The three stats of a card in a row ("V 94 · T 99 · P 99"). `on` = the stat a terrain plays on (gold cell, on the
 * board); `best` marks the card's best stat (gold figure, in the deck builder), where it shines on a terrain.
 */
export function StatStrip({ c, on, best, className = "" }: { c: Card; on?: StatKey; best?: boolean; className?: string }) {
  const top = best ? specialty(c) : undefined;
  return (
    <span className={`ustats ${className}`} aria-hidden="true">
      {STAT_NAMES.map((k) => (
        <span key={k} className={k === on ? "on" : k === top ? "best" : ""}>
          <i>{k[0]}</i>
          {c.stats[k]}
        </span>
      ))}
    </span>
  );
}
