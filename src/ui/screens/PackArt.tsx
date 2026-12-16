import type { PackKind, Sport } from "../../game/types";
import { PACK_NAMES, SPORT_NAMES } from "../../game/constants";
import { Crest, SportIcon } from "../icons";
import { asButton } from "../a11y";

/** A 3D CSS booster pack: front, back, two sides, crimped edges, holo sweep. */
export function PackArt({ kind, sport, torn, still, onClick }: { kind: PackKind; sport?: Sport; torn?: boolean; still?: boolean; onClick?: () => void }) {
  return (
    <div className={`pack3d k-${kind} ${torn ? "torn" : ""} ${still ? "static" : ""}`} {...(onClick ? asButton(onClick, `Déchirer le ${PACK_NAMES[kind]}`) : {})}>
      <div className="box">
        <div className="face backf" />
        <div className="face side l" />
        <div className="face side r" />
        <div className="face front">
          <div className="holo" />
          <div className="content">
            <Crest />
            <div className="pname">{PACK_NAMES[kind]}</div>
            <div className="psport">
              {sport ? (
                <>
                  <SportIcon sport={sport} /> {SPORT_NAMES[sport]}
                </>
              ) : (
                (["foot", "basket", "mma", "catch"] as Sport[]).map((s) => <SportIcon key={s} sport={s} />)
              )}
            </div>
          </div>
          <div className="crimp top" />
          <div className="crimp bottom" />
          <div className="light" />
        </div>
      </div>
    </div>
  );
}
