import { Facts } from "../Facts";
import { Links } from "../Links";
import { useMemo, useState } from "react";
import { useApp } from "../store";
import { Icon } from "../icons";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { craft } from "../../game/economy";
import { CRAFT_COST, RARITY_NAMES, SPORT_NAMES } from "../../game/constants";
import type { Card as CardT, Sport } from "../../game/types";

const PAGE = 60;

export function Collection() {
  const { save, setSave, cat } = useApp();
  const [sport, setSport] = useState<Sport | "all">("all");
  const [rarity, setRarity] = useState<number | -1>(-1);
  const [cost, setCost] = useState<number | -1>(-1);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState<CardT | null>(null);

  const list = useMemo(
    () =>
      cat.cards.filter(
        (c) =>
          (sport === "all" || c.sport === sport) &&
          (rarity < 0 || c.rarity === rarity) &&
          (cost < 0 || c.cost === cost) &&
          (!ownedOnly || save.owned[c.id]) &&
          (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.team.toLowerCase().includes(q.toLowerCase())),
      ),
    [cat, sport, rarity, cost, ownedOnly, q, save.owned],
  );
  const owned = list.filter((c) => save.owned[c.id]).length;

  return (
    <>
      <TopBar title="Collection" />
      <main className="collection">
        <div className="filters">
          <input placeholder="Rechercher un nom, un club…" value={q} onChange={(e) => (setQ(e.target.value), setLimit(PAGE))} />
          <div className="chips">
            {(["all", "foot", "basket", "mma", "catch"] as const).map((s) => (
              <button key={s} className={`chip ${s === "all" ? "" : `sc-${s}`} ${sport === s ? "on" : ""}`} onClick={() => (setSport(s), setLimit(PAGE))}>
                {s === "all" ? "Tous" : SPORT_NAMES[s]}
              </button>
            ))}
          </div>
          <div className="chips">
            <button className={`chip ${rarity < 0 ? "on" : ""}`} onClick={() => setRarity(-1)}>
              Toutes raretés
            </button>
            {RARITY_NAMES.map((n, r) => (
              <button key={n} className={`chip rc${r} ${rarity === r ? "on" : ""}`} onClick={() => (setRarity(r), setLimit(PAGE))}>
                {n}
              </button>
            ))}
          </div>
          <div className="chips">
            <button className={`chip ${cost < 0 ? "on" : ""}`} onClick={() => setCost(-1)}>
              Tout coût
            </button>
            {[1, 2, 3, 4, 5, 6].map((k) => (
              <button key={k} className={`chip ${cost === k ? "on" : ""}`} onClick={() => (setCost(k), setLimit(PAGE))}>
                <Icon name="bolt" className="icon" />{k}
              </button>
            ))}
            <label className="chip">
              <input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} /> Possédées
            </label>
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
            <Card key={c.id} card={c} size="s" owned={!!save.owned[c.id]} onClick={() => setSel(c)} />
          ))}
        </div>
        {limit < list.length && (
          <button className="more" onClick={() => setLimit(limit + PAGE)}>
            Afficher plus ({list.length - limit})
          </button>
        )}
        {sel && (
          <div className="modal" onClick={() => setSel(null)}>
            <div className="detail" onClick={(e) => e.stopPropagation()}>
              <Card card={sel} size="l" tilt showcase={!!save.owned[sel.id]} owned={!!save.owned[sel.id]} />
              <div className="detail-info">
                <h2>{sel.name}</h2>
                <p className="meta">
                  <span className={`sport-tag s-${sel.sport}`}>{SPORT_NAMES[sel.sport]}</span>
                  <span>
                    {sel.team}
                    {sel.nat && <>, {sel.nat}</>}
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
