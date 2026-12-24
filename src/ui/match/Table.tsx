import { AnimatePresence, motion } from "motion/react";
import type { Crest } from "../../club/crest";
import type { StandingRow } from "../../modes/season";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { CrestView } from "../components/CrestView";
import { ZONE_WORDS, type Zone } from "../season/seasonView";
import "./table.css";

export interface TableClub { name: string; crest: Crest }

/** The results shown under a name. */
const FORM = 5;
const RESULTS = { V: "victoire", N: "nul", D: "défaite" } as const;

export interface TableProps {
  rows: StandingRow[];
  clubs: Record<string, TableClub>;
  /** The last five results of each club under its name. */
  form?: boolean;
  /** The lines of promotion, title and relegation. */
  zones?: Zone[];
}

/** The table of the season: given other rows, each club goes to its new place. The player's club is « user ». */
export function Table({ rows, clubs, form = false, zones = [] }: TableProps) {
  const reduce = useReducedMotion();
  return (
    <div className="table" data-form={form || undefined}>
      <p className="table-head" aria-hidden="true">
        <span>J</span><span>Diff.</span><span>Pts</span>
      </p>
      <ol className="table-rows">
        {rows.flatMap((row, i) => {
          const { name, crest } = clubs[row.club]!;
          const diff = row.gf - row.ga;
          const zone = zones.find((z) => (z.kind === "down" ? i + 1 > z.after : i + 1 <= z.after))?.kind;
          const line = zones.find((z) => z.after === i + 1);
          const item = (
            <motion.li key={row.club} layout={reduce ? false : "position"} transition={spring.soft} className="table-row" data-us={row.club === "user" || undefined} data-zone={zone}>
              <b className="table-rank display">{i + 1}</b>
              <CrestView crest={crest} size={28} />
              {form ? (
                <span className="table-club">
                  <span className="table-name display display-line">{name}</span>
                  <Form results={row.form} />
                </span>
              ) : (
                <span className="table-name display display-line">{name}</span>
              )}
              <span className="table-figure num">{row.p}</span>
              <span className="table-figure num">{diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : 0}</span>
              <b className="table-points display">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={row.pts}
                    initial={reduce ? false : { y: "90%", opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={reduce ? undefined : { y: "-90%", opacity: 0 }}
                    transition={{ duration: dur.base }}
                  >
                    {row.pts}
                  </motion.span>
                </AnimatePresence>
              </b>
            </motion.li>
          );
          if (!line) return [item];
          // Beside the rows, under a name of its own: it stays where it is whichever clubs change places around it.
          return [
            item,
            <motion.li key={`zone-${line.kind}`} layout={reduce ? false : "position"} transition={spring.soft} className="table-zone" data-kind={line.kind}>
              <svg viewBox="0 0 10 8" width="10" height="8" aria-hidden="true">
                <path d={line.kind === "down" ? "M0 1h10L5 8z" : "M0 7h10L5 0z"} />
              </svg>
              {ZONE_WORDS[line.kind]}
            </motion.li>,
          ];
        })}
      </ol>
    </div>
  );
}

/** Won, drawn, lost: a full mark, a bar, an outline; the places still to play, a dot. */
function Form({ results }: { results: StandingRow["form"] }) {
  const last = results.slice(-FORM);
  return (
    <span className="table-form">
      {Array.from({ length: FORM }, (_, i) => <i key={i} data-result={last[i]} aria-hidden="true" />)}
      {last.length > 0 && <span className="sr-only">{last.map((r) => RESULTS[r]).join(", ")}</span>}
    </span>
  );
}
