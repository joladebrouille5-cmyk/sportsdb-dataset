import { Card } from "../Card";
import { Walkout } from "./Walkout";
import type { Catalog, Sport } from "../../game/types";

/** ?preview : one card per rarity × sport.  ?preview=big : large showcase cards (visual checks). */
export function Preview({ cat }: { cat: Catalog }) {
  const big = location.search.includes("big");
  if (location.search.includes("walkout")) {
    const r = location.search.includes("epic") ? 3 : 4;
    return <Walkout card={cat.bucket.foot[r][0]} onDone={() => {}} />;
  }
  const sports: Sport[] = ["foot", "basket", "mma", "catch"];
  if (big)
    return (
      <div className="preview dark">
        <div className="row">
          {[2, 3, 4].map((r) => (
            <Card key={r} card={cat.bucket.foot[r][0]} size="l" showcase />
          ))}
        </div>
      </div>
    );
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
