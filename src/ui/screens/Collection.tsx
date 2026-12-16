import { Facts } from "../Facts";
import { Links } from "../Links";
import { useMemo, useState } from "react";
import { useApp } from "../store";
import { Icon } from "../icons";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { useDismiss } from "../a11y";
import { countryName, fold } from "../labels";
import { craft } from "../../game/economy";
import { CRAFT_COST, RARITY_NAMES, SPORT_NAMES } from "../../game/constants";
import type { Card as CardT, Sport, StatKey } from "../../game/types";

const PAGE = 60;
/** Collection order (default: catalogue number), or best first on the note or a stat (to find the specialists of a terrain). */
type SortKey = "id" | "note" | StatKey;
const SORTS: [SortKey, string][] = [["id", "Numéro"], ["note", "Note"], ["VIT", "VIT"], ["TEC", "TEC"], ["PUI", "PUI"]];

export function Collection() {
  const { save, setSave, cat } = useApp();
  const [sport, setSport] = useState<Sport | "all">("all");
  const [rarity, setRarity] = useState<number | -1>(-1);
  const [cost, setCost] = useState<number | -1>(-1);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("id");
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState<CardT | null>(null);
  useDismiss(sel ? () => setSel(null) : null);

  // names and clubs without accents, so "mbappe" finds "Mbappé" and "koln" finds "FC Köln"
  const haystack = useMemo(() => new Map(cat.cards.map((c) => [c.id, fold(`${c.name} ${c.team}`)])), [cat]);
  const list = useMemo(() => {
    const needle = fold(q.trim());
    const found = cat.cards.filter(
      (c) =>
        (sport === "all" || c.sport === sport) &&
        (rarity < 0 || c.rarity === rarity) &&
        (cost < 0 || c.cost === cost) &&
        (!ownedOnly || save.owned[c.id]) &&
        (!needle || haystack.get(c.id)!.includes(needle)),
    );
    if (sort === "id") return found;
    const val = (c: CardT) => (sort === "note" ? c.note : c.stats[sort]);
    return [...found].sort((a, b) => val(b) - val(a) || a.id - b.id);
  }, [cat, haystack, sport, rarity, cost, ownedOnly, q, save.owned, sort]);
  const owned = list.filter((c) => save.owned[c.id]).length;

  return (
    <>
      <TopBar title="Collection" />
      <main className="collection">
        <div className="filters">
          <input type="search" aria-label="Rechercher une carte" placeholder="Rechercher un nom, un club…" value={q} onChange={(e) => (setQ(e.target.value), setLimit(PAGE))} />
          <div className="chips">
            {(["all", "foot", "basket", "mma", "catch"] as const).map((s) => (
              <button key={s} className={`chip ${s === "all" ? "" : `sc-${s}`} ${sport === s ? "on" : ""}`} aria-pressed={sport === s} onClick={() => (setSport(s), setLimit(PAGE))}>
                {s === "all" ? "Tous" : SPORT_NAMES[s]}
              </button>
            ))}
          </div>
          <div className="chips">
            <button className={`chip ${rarity < 0 ? "on" : ""}`} aria-pressed={rarity < 0} onClick={() => (setRarity(-1), setLimit(PAGE))}>
              Toutes raretés
            </button>
            {RARITY_NAMES.map((n, r) => (
              <button key={n} className={`chip rc${r} ${rarity === r ? "on" : ""}`} aria-pressed={rarity === r} onClick={() => (setRarity(r), setLimit(PAGE))}>
                {n}
              </button>
            ))}
          </div>
          <div className="chips">
            <button className={`chip ${cost < 0 ? "on" : ""}`} aria-pressed={cost < 0} onClick={() => (setCost(-1), setLimit(PAGE))}>
              Tout coût
            </button>
            {[1, 2, 3, 4, 5, 6].map((k) => (
              <button key={k} className={`chip ${cost === k ? "on" : ""}`} aria-pressed={cost === k} onClick={() => (setCost(k), setLimit(PAGE))}>
                <Icon name="bolt" className="icon" />{k}
              </button>
            ))}
            <label className="chip">
              <input type="checkbox" checked={ownedOnly} onChange={(e) => (setOwnedOnly(e.target.checked), setLimit(PAGE))} /> Possédées
            </label>
          </div>
          <div className="chips" role="group" aria-label="Trier">
            <span className="chips-label">Trier</span>
            {SORTS.map(([k, label]) => (
              <button key={k} className={`chip ${sort === k ? "on" : ""}`} aria-pressed={sort === k} onClick={() => (setSort(k), setLimit(PAGE))}>
                {label}
              </button>
            ))}
          </div>
          <p className="progress">
            {owned} / {list.length} possédées
            <span className="bar">
              <i style={{ width: `${(100 * owned) / Math.max(1, list.length)}%` }} />
            </span>
          </p>
        </div>
        <div className="grid">
          {list.slice(0, limit).map((c) => (
            <Card key={c.id} card={c} size="s" owned={!!save.owned[c.id]} highlightStat={sort === "id" || sort === "note" ? undefined : sort} onClick={() => setSel(c)} />
          ))}
        </div>
        {limit < list.length && (
          <button className="more" onClick={() => setLimit(limit + PAGE)}>
            Afficher plus ({list.length - limit})
          </button>
        )}
        {sel && (
          <div className="modal" role="dialog" aria-modal="true" aria-label={`${sel.name}, détail`} onClick={() => setSel(null)}>
            <div className="detail" onClick={(e) => e.stopPropagation()}>
              <Card card={sel} size="l" tilt showcase={!!save.owned[sel.id]} owned={!!save.owned[sel.id]} />
              <div className="detail-info">
                <h2>{sel.name}</h2>
                <p className="meta">
                  <span className={`sport-tag s-${sel.sport}`}>{SPORT_NAMES[sel.sport]}</span>
                  <span>
                    {sel.team}
                    {countryName(sel) && <>, {countryName(sel)}</>}
                  </span>
                </p>
                <Links c={sel} />
                <Facts c={sel} />
                {!save.owned[sel.id] && (
                  <button
                    className="primary"
                    disabled={save.dust < CRAFT_COST[sel.rarity]}
                    onClick={() => {
                      const s = craft(save, sel.id, cat);
                      if (s) setSave(s);
                    }}
                  >
                    Fabriquer pour <Icon name="dust" /> {CRAFT_COST[sel.rarity]}
                  </button>
                )}
                <button onClick={() => setSel(null)}>Fermer</button>
                {sel.bio && <p className="bio">{sel.bio}</p>}
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
