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
  // ?preview=sizes&ids=1,19,73 : each card as in the collection (s), in the hand (compact) and in the detail sheet (l)
  if (location.search.includes("sizes")) {
    const ids = (new URLSearchParams(location.search).get("ids") ?? "1,19,73").split(",").map(Number);
    return (
      <div className="preview dark sizes">
        {ids.map((id) => cat.byId.get(id)).filter((c) => c != null).map((c) => (
          <div key={c.id} className="row" data-id={c.id}>
            <div className="grid"><Card card={c} size="s" /></div>
            <div className="hand"><div className="hcard"><Card card={c} size="s" compact /></div></div>
            <Card card={c} size="l" />
          </div>
        ))}
      </div>
    );
  }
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
