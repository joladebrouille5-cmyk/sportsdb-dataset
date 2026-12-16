import type { PackKind, Sport } from "../../game/types";
import { PACK_NAMES, SPORT_NAMES } from "../../game/constants";
import { Crest, SportIcon } from "../icons";

export function PackArt({ kind, sport, torn, onClick }: { kind: PackKind; sport?: Sport; torn?: boolean; onClick?: () => void }) {
  return (
    <div className={`pack pack-${kind} ${torn ? "torn" : ""}`} onClick={onClick}>
      <div className="pack-top" />
      <div className="pack-body">
        <Crest />
        <div className="pack-name">{PACK_NAMES[kind]}</div>
        {sport ? (
          <div className="pack-sport">
            <SportIcon sport={sport} /> {SPORT_NAMES[sport]}
          </div>
        ) : (
          <div className="pack-sport">
            {(["foot", "basket", "mma", "catch"] as Sport[]).map((s) => (
              <SportIcon key={s} sport={s} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
