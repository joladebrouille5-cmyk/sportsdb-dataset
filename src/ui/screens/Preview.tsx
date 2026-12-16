import { Card } from "../Card";
import type { Catalog, Sport } from "../../game/types";

/** ?preview : one card per rarity × sport, for visual checks. */
export function Preview({ cat }: { cat: Catalog }) {
  const sports: Sport[] = ["foot", "basket", "mma", "catch"];
  return (
    <div className="preview">
      {sports.map((s) => (
        <div key={s} className="row">
          {[0, 1, 2, 3, 4].map((r) => {
            const c = cat.bucket[s][r][0];
            return c ? <Card key={r} card={c} size="m" /> : null;
          })}
        </div>
      ))}
    </div>
  );
}
