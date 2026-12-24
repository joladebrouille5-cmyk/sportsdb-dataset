import { ordinal } from "./seasonView";
import "./story.css";

/** A rank as French writes it: the ending small and raised, also where the line is in capitals. */
export function Ordinal({ rank }: { rank: number }) {
  return <>{rank}<sup className="ordinal">{ordinal(rank).slice(String(rank).length)}</sup></>;
}
