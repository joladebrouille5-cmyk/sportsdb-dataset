import { useEffect, useMemo, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon, SportIcon } from "../icons";
import { abilityText } from "../../game/abilities";
import { validateDeck } from "../../game/deck";
import { rewardFor } from "../../game/economy";
import { LEVEL_NAMES, REWARD_OTHER, REWARD_WIN } from "../../game/constants";
import {
  applyPlays, canPlay, endTurn, energyUsed, newMatch, slotsOf, standing, terrainOf, TURNS, unitPower, winner,
  type Match as MatchT, type Play, type Unit,
} from "../../game/match";
import { aiDeck, aiPlays } from "../../game/matchAi";
import type { Card as CardT, Level } from "../../game/types";

const TUTO = [
  { t: "3 terrains", b: "La puissance d'une carte, c'est sa note. Sur un terrain VIT, TEC ou PUI, un spécialiste gagne l'écart entre cette stat et sa note ; ★ = la note seule. Chaque terrain a sa propre règle. Les terrains se dévoilent aux tours 1, 2 et 3." },
  { t: "Pose tes cartes", b: "Ton énergie = le numéro du tour (1 à 6). Touche une carte de ta main, puis un terrain. Un athlète sur le terrain de son sport gagne +2 ; même club ou même pays sur un terrain : ils se boostent." },
  { t: "Gagne 2 terrains sur 3", b: "Les deux camps jouent en secret puis tout se révèle. Après le tour 6, celui qui a le plus de puissance sur 2 terrains l'emporte. Peu communs et plus : capacités spéciales !" },
];

function UnitTile({ c, power, staged, fresh, delay, onClick }: { c: CardT; power: number; staged?: boolean; fresh?: boolean; delay?: number; onClick?: () => void }) {
  return (
    <div className={`unit r${c.rarity} ${staged ? "staged" : ""} ${fresh ? "fresh" : ""}`} style={{ animationDelay: `${delay ?? 0}s` }} onClick={onClick}>
      <img src={c.img} alt={c.name} draggable={false} />
      <span className="ucost">{c.cost}</span>
      {c.ab && <span className="uab" title={c.ab.name}>★</span>}
      <span className={`upw ${power < 0 ? "neg" : ""}`}>{power}</span>
    </div>
  );
}

export function Match() {
  const { save, setSave, cat, rng, go } = useApp();
  const [level, setLevel] = useState<Level | null>(null);
  const [m, setM] = useState<MatchT | null>(null);
  const [prevUid, setPrevUid] = useState(0);
  const [staged, setStaged] = useState<Play[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [zoom, setZoom] = useState<{ c: CardT; p?: number } | null>(null);
  const [tuto, setTuto] = useState(save.tuto ? -1 : 0);
  const [reward, setReward] = useState<{ res: "win" | "loss" | "draw"; coins: number } | null>(null);
  const deckOk = validateDeck(save.deck, save, cat);

  const start = (lv: Level) => {
    setLevel(lv);
    const mm = newMatch(save.deck, aiDeck(cat, lv, rng), rng);
    setM(mm);
    setPrevUid(mm.uid);
    setStaged([]);
    setSel(null);
    setReward(null);
  };

  // Board as the player sees it: their hidden plays placed (no "À la pose" yet).
  const view = useMemo(() => (m ? applyPlays(m, cat, 0, staged) : null), [m, staged, cat]);
  const preview = useMemo(() => {
    if (!m || !view || sel == null) return null;
    return [0, 1, 2].map((li) => {
      if (!canPlay(m, cat, 0, staged, sel, li)) return null;
      const v2 = applyPlays(view, cat, 0, [{ id: sel, lane: li }]);
      const u = v2.lanes[li].units[v2.lanes[li].units.length - 1];
      return unitPower(v2, cat, li, u);
    });
  }, [m, view, sel, staged, cat]);

  useEffect(() => {
    if (!m || !m.over || revealing || reward || level == null) return;
    const w = winner(m, cat);
    const res = w === 0 ? "win" : w === 1 ? "loss" : "draw";
    const coins = rewardFor(res, level);
    setSave({ ...save, coins: save.coins + coins, wins: save.wins + (res === "win" ? 1 : 0), losses: save.losses + (res === "loss" ? 1 : 0) });
    setReward({ res, coins });
  }, [m, revealing, reward, level, cat, save, setSave]);

  if (!m || level == null)
    return (
      <>
        <TopBar title="Match" />
        <main className="duel-setup">
          {!deckOk.ok ? (
            <div className="panel pad">
              <p>Ton deck n'est pas prêt : {deckOk.reason}</p>
              <button className="primary" onClick={() => go("deck")}>
                Composer mon deck
              </button>
            </div>
          ) : (
            <>
              <h2>Choisis ton adversaire</h2>
              <div className="levels">
                {([0, 1, 2] as Level[]).map((lv) => (
                  <button key={lv} className={`big lv${lv}`} onClick={() => start(lv)}>
                    <span>
                      {LEVEL_NAMES[lv]}
                      <small>
                        victoire +{REWARD_WIN[lv]} · défaite ou nul +{REWARD_OTHER}
                      </small>
                    </span>
                    <Icon name="coin" />
                  </button>
                ))}
              </div>
              <button onClick={() => go("deck")}>
                <Icon name="deck" /> Modifier mon deck
              </button>
              <p className="hint">6 tours · 3 terrains · gagne-en 2 sur 3.</p>
            </>
          )}
        </main>
      </>
    );

  const v = view!;
  const st = standing(v, cat);
  const used = energyUsed(staged, cat);
  const left = m.turn - used;
  const handIds = new Set(staged.map((p) => p.id));

  const playOn = (li: number) => {
    if (sel == null || revealing || m.over) return;
    if (!canPlay(m, cat, 0, staged, sel, li)) return;
    setStaged([...staged, { id: sel, lane: li }]);
    setSel(null);
  };
  const unstage = (id: number) => !revealing && setStaged(staged.filter((p) => p.id !== id));
  const finishTurn = () => {
    if (revealing || m.over) return;
    const ai = aiPlays(m, cat, 1, level, rng);
    const next = endTurn(m, cat, [staged, ai], rng);
    setPrevUid(m.uid);
    setM(next);
    setStaged([]);
    setSel(null);
    setRevealing(true);
    const placed = next.events.filter((e) => e.kind === "place").length;
    setTimeout(() => setRevealing(false), 700 + placed * 260);
  };

  const order = new Map(m.over || revealing ? m.events.filter((e) => e.kind === "place").map((e, i) => [e.uid!, i]) : []);
  const tile = (li: number, u: Unit) => {
    const c = cat.byId.get(u.id)!;
    const isStaged = u.side === 0 && u.uid >= m.uid;
    const fresh = revealing && u.uid >= prevUid && u.uid < m.uid;
    const p = unitPower(v, cat, li, u);
    return (
      <UnitTile
        key={u.uid}
        c={c}
        power={p}
        staged={isStaged}
        fresh={fresh}
        delay={(order.get(u.uid) ?? 0) * 0.26}
        onClick={() => (isStaged ? unstage(u.id) : setZoom({ c, p }))}
      />
    );
  };

  return (
    <>
      <TopBar title={`Match · ${LEVEL_NAMES[level]}`} />
      <main className="match">
        <div className="hud">
          <span className="turn">
            Tour <b>{m.over ? TURNS : m.turn}</b>/{TURNS}
          </span>
          <span className="score">
            <b className="me">{st.won[0]}</b> – <b className="ai">{st.won[1]}</b>
          </span>
          <span className={`energy-orb ${left === 0 ? "empty" : ""}`}>
            <Icon name="bolt" />
            {m.over ? 0 : left}
          </span>
        </div>
        <div className="lanes">
          {v.lanes.map((l, li) => {
            const t = terrainOf(l);
            const [me, ai] = st.lanes[li];
            const can = sel != null && preview?.[li] != null;
            const slots = slotsOf(l);
            const mine = l.units.filter((u) => u.side === 0);
            const theirs = l.units.filter((u) => u.side === 1);
            return (
              <div key={li} className={`lane ${can ? "target" : ""} ${sel != null && !can ? "blocked" : ""}`} onClick={() => playOn(li)}>
                <div className="side ai">
                  {theirs.map((u) => tile(li, u))}
                  {Array.from({ length: Math.max(0, slots - theirs.length) }, (_, i) => (
                    <i key={i} className="slot" />
                  ))}
                </div>
                <div className={`terrain ${l.revealed ? `t-${t.sport ?? "neutral"}` : "hidden"}`}>
                  <span className={`lp ai ${ai > me ? "lead" : ""}`}>{ai}</span>
                  {l.revealed ? (
                    <>
                      <div className="tname">
                        {t.sport && <SportIcon sport={t.sport} />}
                        {t.name}
                      </div>
                      <div className="tstat">{t.stat === "★" ? "★ Note" : t.stat}</div>
                      <div className="trule">{t.text}</div>
                    </>
                  ) : (
                    <>
                      <div className="tname">?</div>
                      <div className="trule">Dévoilé au tour {li + 1}</div>
                    </>
                  )}
                  <span className={`lp me ${me > ai ? "lead" : ""}`}>{me}</span>
                  {can && <span className="ghost">+{preview![li]}</span>}
                </div>
                <div className="side me">
                  {mine.map((u) => tile(li, u))}
                  {Array.from({ length: Math.max(0, slots - mine.length) }, (_, i) => (
                    <i key={i} className="slot" />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {revealing && (
          <div className="events">
            {m.events
              .filter((e) => e.kind !== "place")
              .map((e, i) => (
                <div key={i} className={`ev ${e.side ? "ai" : "me"}`} style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                  {e.text}
                </div>
              ))}
          </div>
        )}
        <div className="hand">
          {m.hand[0]
            .filter((h) => !handIds.has(h.id))
            .map((h) => {
              const c = cat.byId.get(h.id)!;
              const afford = !m.over && c.cost <= left;
              return (
                <div
                  key={h.id}
                  className={`hcard ${sel === h.id ? "sel" : ""} ${afford ? "" : "dim"}`}
                  onClick={() => (sel === h.id ? setZoom({ c }) : afford && setSel(h.id))}
                >
                  <Card card={c} size="xs" />
                  {h.mod > 0 && <span className="hmod">+{h.mod}</span>}
                </div>
              );
            })}
          {m.pile[0].length > 0 && <div className="pile">{m.pile[0].length}</div>}
        </div>
        <div className="actions">
          {sel != null ? <span className="hint">Touche un terrain (re-touche la carte pour la voir en grand)</span> : <span className="hint">{staged.length ? "Touche une carte posée pour la reprendre" : ""}</span>}
          <button className="primary" disabled={revealing || m.over} onClick={finishTurn}>
            {m.turn === TURNS ? "Dernier tour !" : "Fin du tour"}
          </button>
        </div>

        {zoom && (
          <div className="modal" onClick={() => setZoom(null)}>
            <div className="detail">
              <Card card={zoom.c} size="l" tilt />
              <div className="detail-info">
                <h2>{zoom.c.name}</h2>
                {zoom.p != null && <p>Puissance ici : <b>{zoom.p}</b></p>}
                {zoom.c.ab ? (
                  <p>
                    <b className="gold">{zoom.c.ab.name}</b> — {abilityText(zoom.c)}
                  </p>
                ) : (
                  <p className="muted">Pas de capacité (Commun).</p>
                )}
              </div>
            </div>
          </div>
        )}

        {tuto >= 0 && (
          <div className="modal tuto">
            <div className="bubble panel">
              <div className="step">
                {tuto + 1}/{TUTO.length}
              </div>
              <h2>{TUTO[tuto].t}</h2>
              <p>{TUTO[tuto].b}</p>
              <button
                className="primary"
                onClick={() => {
                  if (tuto < TUTO.length - 1) setTuto(tuto + 1);
                  else {
                    setTuto(-1);
                    setSave({ ...save, tuto: true });
                  }
                }}
              >
                {tuto < TUTO.length - 1 ? "Suivant" : "C'est parti !"}
              </button>
            </div>
          </div>
        )}

        {reward && (
          <div className="modal end">
            <div className="endbox">
              <div className={`end-banner ${reward.res}`}>{reward.res === "win" ? "VICTOIRE" : reward.res === "loss" ? "DÉFAITE" : "MATCH NUL"}</div>
              <p className="muted">
                Terrains {st.won[0]} – {st.won[1]} · puissance totale {st.total[0]} – {st.total[1]}
              </p>
              <p className="reward">
                +{reward.coins} <Icon name="coin" />
              </p>
              <div className="row">
                <button className="primary" onClick={() => start(level)}>
                  Rejouer
                </button>
                <button
                  onClick={() => {
                    setReward(null);
                    setM(null);
                  }}
                >
                  Changer de niveau
                </button>
                <button onClick={() => go("home")}>Accueil</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
