import { AnimatePresence, motion } from "motion/react";
import type { Crest } from "../../club/crest";
import type { StandingRow } from "../../modes/season";
import { dur, spring, useReducedMotion } from "../../fx/motion";
import { CrestView } from "../components/CrestView";
import "./table.css";

export interface TableClub { name: string; crest: Crest }

/** The table of the season: given other rows, each club goes to its new place. The player's club is « user ». */
export function Table({ rows, clubs }: { rows: StandingRow[]; clubs: Record<string, TableClub> }) {
  const reduce = useReducedMotion();
  return (
    <div className="table">
      <p className="table-head" aria-hidden="true">
        <span>J</span><span>Diff.</span><span>Pts</span>
      </p>
      <ol className="table-rows">
        {rows.map((row, i) => {
          const { name, crest } = clubs[row.club]!;
          const diff = row.gf - row.ga;
          return (
            <motion.li key={row.club} layout={!reduce} transition={spring.card} className="table-row" data-us={row.club === "user" || undefined}>
              <b className="table-rank display">{i + 1}</b>
              <CrestView crest={crest} size={28} />
              <span className="table-name display display-line">{name}</span>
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
        })}
      </ol>
    </div>
  );
}
