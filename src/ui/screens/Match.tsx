import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon, SportIcon } from "../icons";
import { Venue } from "../Venue";
import { validateDeck } from "../../game/deck";
import { rewardFor } from "../../game/economy";
import { LEVEL_NAMES, REWARD_OTHER, REWARD_WIN, SPORT_NAMES } from "../../game/constants";
import {
  AFFINITY, applyPlays, basePower, canPlay, notePower, endTurn, energyUsed, newMatch, playBlock, slotsOf, standing, terrainOf, TURNS, unitPower, winner,
  type Block, type Match as MatchT, type Play, type Unit,
} from "../../game/match";
import { aiDeck, aiPlays } from "../../game/matchAi";
import type { Card as CardT, Level } from "../../game/types";

const TUTO = [
  { t: "3 terrains", b: "Puissance de base = note − 48 (minimum 1) : une carte notée 73 vaut 25. Sur un terrain VIT, TEC ou PUI, un spécialiste gagne en plus l'écart entre cette stat et sa note ; ★ = pas de bonus. Chaque terrain a sa règle : touche-le pour la lire. Les terrains se dévoilent aux tours 1, 2 et 3." },
  { t: "Pose tes cartes", b: `Ton énergie = le numéro du tour (1 à 6). Touche une carte de ta main : sa fiche s'ouvre avec un bouton par terrain et la puissance qu'elle y aurait. Un athlète sur le terrain de son sport (pelouse, parquet, ring, cage) gagne +${AFFINITY} ; même club ou même pays sur un terrain : ils se boostent.` },
  { t: "Gagne 2 terrains sur 3", b: "Les deux camps jouent en secret puis tout se révèle. Tant que le tour n'est pas fini, appui long sur une carte posée pour la reprendre. Après le tour 6, celui qui a le plus de puissance sur 2 terrains l'emporte." },
];

const BLOCK_TEXT: Record<Block, string> = { over: "Match terminé", notInHand: "Déjà posée", energy: "⚡ insuffisante", closed: "Terrain fermé", full: "Complet" };
const AXIS_TEXT: Record<string, string> = {
  VIT: "Axe VIT : chaque carte gagne l'écart entre sa VIT et sa note (si positif).",
  TEC: "Axe TEC : chaque carte gagne l'écart entre sa TEC et sa note (si positif).",
  PUI: "Axe PUI : chaque carte gagne l'écart entre sa PUI et sa note (si positif).",
  "★": "Axe ★ : pas de bonus de stat, seule la note compte.",
};

/** Tap opens, a long press (≥ 450 ms) triggers `onLong` instead. */
function usePress(onTap: () => void, onLong?: () => void) {
  const t = useRef<number | undefined>(undefined);
  const long = useRef(false);
  const clear = () => window.clearTimeout(t.current);
  return {
    onPointerDown: () => {
      long.current = false;
      if (onLong) t.current = window.setTimeout(() => ((long.current = true), onLong()), 450);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!long.current) onTap();
    },
  };
}

/** Placed card: photo, current power, cost. Nothing else (details on tap). */
function UnitTile({ c, power, home, staged, fresh, delay, onTap, onLong }: { c: CardT; power: number; home?: boolean; staged?: boolean; fresh?: boolean; delay?: number; onTap: () => void; onLong?: () => void }) {
  const press = usePress(onTap, onLong);
  return (
    <button
      type="button"
      className={`unit r${c.rarity} ${home ? `home s-${c.sport}` : ""} ${staged ? "staged" : ""} ${fresh ? "fresh" : ""}`}
      style={{ animationDelay: `${delay ?? 0}s` }}
      aria-label={`${c.name}, puissance ${power}, coût ${c.cost}${home ? `, à domicile +${AFFINITY}` : ""}`}
      {...press}
    >
      <img src={c.img} alt="" draggable={false} />
      <span className="ucost">{c.cost}</span>
      {home && (
        <span className="uhome">
          <SportIcon sport={c.sport} />
        </span>
      )}
      <span className={`upw ${power < notePower(c) ? "neg" : power > notePower(c) ? "pos" : ""}`}>{power}</span>
    </button>
  );
}

/** Dev only (?fullboard): turn 6 with every slot of the 3 terrains taken, for layout checks. */
function fullBoard(m0: MatchT): MatchT {
  const m: MatchT = JSON.parse(JSON.stringify(m0));
  m.turn = TURNS;
  const ids = [...m.pile[0], ...m.pile[1], ...m.hand[0].map((h) => h.id), ...m.hand[1].map((h) => h.id)];
  let k = 0;
  m.lanes.forEach((l) => {
    l.revealed = true;
    for (const side of [0, 1] as const) for (let i = 0; i < slotsOf(l); i++) l.units.push({ uid: m.uid++, id: ids[k++ % ids.length], side, turn: 1 + (i % 6), mod: 0 });
  });
  m.hand[0] = m.hand[0].slice(0, 2);
  return m;
}

type Sheet = { kind: "hand"; id: number } | { kind: "unit"; li: number; uid: number } | { kind: "terrain"; li: number } | null;

export function Match() {
  const { save, setSave, cat, rng, go } = useApp();
  const [level, setLevel] = useState<Level | null>(null);
  const [m, setM] = useState<MatchT | null>(null);
  const [prevUid, setPrevUid] = useState(0);
  const [staged, setStaged] = useState<Play[]>([]);
  const [revealing, setRevealing] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [tuto, setTuto] = useState(save.tuto ? -1 : 0);
  const [reward, setReward] = useState<{ res: "win" | "loss" | "draw"; coins: number } | null>(null);
  const deckOk = validateDeck(save.deck, save, cat);

  const start = (lv: Level) => {
    setLevel(lv);
    let mm = newMatch(save.deck, aiDeck(cat, lv, rng), rng);
    if (import.meta.env.DEV) {
      const forced = new URLSearchParams(location.search).get("terrains")?.split(",");
      forced?.forEach((tid, i) => mm.lanes[i] && (mm.lanes[i].tid = tid));
      if (location.search.includes("reveal")) mm.lanes.forEach((l) => (l.revealed = true));
      if (location.search.includes("fullboard")) mm = fullBoard(mm);
    }
    setM(mm);
    setPrevUid(mm.uid);
    setStaged([]);
    setSheet(null);
    setReward(null);
  };

  // Board as the player sees it: their hidden plays placed (no "À la pose" yet).
  const view = useMemo(() => (m ? applyPlays(m, cat, 0, staged) : null), [m, staged, cat]);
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
  const busy = revealing || m.over;

  const play = (id: number, li: number) => {
    if (busy || !canPlay(m, cat, 0, staged, id, li)) return;
    setStaged([...staged, { id, lane: li }]);
    setSheet(null);
  };
  const unstage = (id: number) => {
    if (revealing) return;
    setStaged(staged.filter((p) => p.id !== id));
    setSheet(null);
  };
  const finishTurn = () => {
    if (busy) return;
    const ai = aiPlays(m, cat, 1, level, rng);
    const next = endTurn(m, cat, [staged, ai], rng);
    setPrevUid(m.uid);
    setM(next);
    setStaged([]);
    setSheet(null);
    setRevealing(true);
    const placed = next.events.filter((e) => e.kind === "place").length;
    setTimeout(() => setRevealing(false), 700 + placed * 260);
  };

  /** Lanes a hand card could go to now (with the power it would have there), or why not. */
  const options = (id: number) =>
    [0, 1, 2].map((li) => {
      const block = playBlock(m, cat, 0, staged, id, li);
      if (block) return { li, block, power: null };
      const v2 = applyPlays(v, cat, 0, [{ id, lane: li }]);
      const u = v2.lanes[li].units[v2.lanes[li].units.length - 1];
      return { li, block: null, power: unitPower(v2, cat, li, u) };
    });
  const laneName = (li: number) => (v.lanes[li].revealed ? terrainOf(v.lanes[li]).name : `Terrain ${li + 1} (caché)`);

  const order = new Map(m.over || revealing ? m.events.filter((e) => e.kind === "place").map((e, i) => [e.uid!, i]) : []);
  const tile = (li: number, u: Unit) => {
    const c = cat.byId.get(u.id)!;
    const isStaged = u.side === 0 && u.uid >= m.uid;
    const fresh = revealing && u.uid >= prevUid && u.uid < m.uid;
    const lane = v.lanes[li];
    return (
      <UnitTile
        key={u.uid}
        c={c}
        home={lane.revealed && terrainOf(lane).sport === c.sport}
        power={unitPower(v, cat, li, u)}
        staged={isStaged}
        fresh={fresh}
        delay={(order.get(u.uid) ?? 0) * 0.26}
        onTap={() => setSheet({ kind: "unit", li, uid: u.uid })}
        onLong={isStaged ? () => unstage(u.id) : undefined}
      />
    );
  };

  const sheetUnit = sheet?.kind === "unit" ? v.lanes[sheet.li].units.find((u) => u.uid === sheet.uid) : undefined;

  return (
    <>
      <TopBar title={`Match · ${LEVEL_NAMES[level]}`} />
      <main className="match">
        <div className="hud">
          <span className="turn">
            Tour <b>{m.over ? TURNS : m.turn}</b>/{TURNS}
          </span>
          <span className="score" aria-label="Terrains gagnés">
            <b className="me">{st.won[0]}</b> – <b className="ai">{st.won[1]}</b>
          </span>
          <span className={`energy-orb ${left === 0 ? "empty" : ""}`} aria-label="Énergie restante">
            <Icon name="bolt" />
            {m.over ? 0 : left}
          </span>
        </div>
        <div className="lanes">
          {v.lanes.map((l, li) => {
            const t = terrainOf(l);
            const [me, ai] = st.lanes[li];
            const slots = slotsOf(l);
            const mine = l.units.filter((u) => u.side === 0);
            const theirs = l.units.filter((u) => u.side === 1);
            const kind = l.revealed ? (t.sport ?? "neutral") : "hidden";
            return (
              <div key={li} className={`lane l-${kind} ${l.revealed ? `lt-${l.tid}` : ""}`}>
                <Venue key={`${l.tid}-${l.revealed}`} kind={kind} tid={l.revealed ? l.tid : undefined} />
                <div className="side ai">
                  {theirs.map((u) => tile(li, u))}
                  {Array.from({ length: Math.max(0, slots - theirs.length) }, (_, i) => (
                    <i key={i} className="slot" />
                  ))}
                </div>
                <button type="button" className={`terrain ${l.revealed ? `t-${t.sport ?? "neutral"}` : "hidden"}`} onClick={() => setSheet({ kind: "terrain", li })}>
                  <span className={`lp ai ${ai > me ? "lead" : ""}`} aria-label="Score adverse">{ai}</span>
                  {l.revealed ? (
                    <>
                      <span className="tname">{t.name}</span>
                      <span className={`taxis ${t.stat === "★" ? "star" : ""}`}>
                        {t.sport && (
                          <span className={`thome s-${t.sport}`} aria-label={`Athlètes ${SPORT_NAMES[t.sport]} +${AFFINITY}`}>
                            <SportIcon sport={t.sport} />+{AFFINITY}
                          </span>
                        )}
                        {t.stat}
                      </span>
                      <span className="trule">{t.short}</span>
                    </>
                  ) : (
                    <>
                      <span className="tname">?</span>
                      <span className="trule">Dévoilé au tour {li + 1}</span>
                    </>
                  )}
                  <span className={`lp me ${me > ai ? "lead" : ""}`} aria-label="Ton score">{me}</span>
                </button>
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
        <div className="hand">
          {m.hand[0]
            .filter((h) => !handIds.has(h.id))
            .map((h) => {
              const c = cat.byId.get(h.id)!;
              const opts = options(h.id);
              const ok = opts.some((o) => !o.block);
              const why = m.over ? "" : c.cost > left ? BLOCK_TEXT.energy : ok ? "" : "Aucune place";
              return (
                <button type="button" key={h.id} className={`hcard ${ok ? "" : "dim"}`} onClick={() => setSheet({ kind: "hand", id: h.id })} aria-label={`${c.name}${why ? ` — ${why}` : ""}`}>
                  <Card card={c} size="s" compact />
                  {h.mod > 0 && <span className="hmod">+{h.mod}</span>}
                  {why && <span className="why">{why}</span>}
                </button>
              );
            })}
          {m.pile[0].length > 0 && (
            <div className="pile" aria-label="Cartes restantes dans la pioche">
              {m.pile[0].length}
            </div>
          )}
        </div>
        <div className="actions">
          <span className="hint">
            {m.over
              ? ""
              : staged.length
                ? "Appui long sur une carte posée pour la reprendre"
                : m.hand[0].some((h) => [0, 1, 2].some((li) => canPlay(m, cat, 0, staged, h.id, li)))
                  ? "Touche une carte pour la jouer"
                  : "Rien à jouer : termine le tour"}
          </span>
          <button className="primary" disabled={busy} onClick={finishTurn}>
            {m.turn === TURNS ? "Dernier tour !" : "Fin du tour"}
          </button>
        </div>

        {sheet?.kind === "hand" && (() => {
          const c = cat.byId.get(sheet.id)!;
          return (
            <div className="modal sheet" onClick={() => setSheet(null)}>
              <div className="detail" onClick={(e) => e.stopPropagation()}>
                <Card card={c} size="l" tilt />
                <div className="detail-info">
                  <div className="lane-picks">
                    {options(c.id).map((o) => (
                      <button key={o.li} className={o.block ? "" : "primary"} disabled={!!o.block || busy} onClick={() => play(c.id, o.li)}>
                        <span className="lp-name">
                          {laneName(o.li)}
                          {v.lanes[o.li].revealed && terrainOf(v.lanes[o.li]).sport === c.sport && (
                            <span className={`lp-home s-${c.sport}`}>
                              <SportIcon sport={c.sport} />+{AFFINITY}
                            </span>
                          )}
                        </span>
                        <span className="lp-val">{o.block ? BLOCK_TEXT[o.block] : `Puissance ${o.power}`}</span>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setSheet(null)}>Fermer</button>
                </div>
              </div>
            </div>
          );
        })()}

        {sheet?.kind === "unit" && sheetUnit && (() => {
          const c = cat.byId.get(sheetUnit.id)!;
          const lane = v.lanes[sheet.li];
          const p = unitPower(v, cat, sheet.li, sheetUnit);
          const base = notePower(c);
          const axis = basePower(c, lane) - base;
          const home = lane.revealed && terrainOf(lane).sport === c.sport ? AFFINITY : 0;
          const other = p - base - axis - home;
          const isStaged = sheetUnit.side === 0 && sheetUnit.uid >= m.uid;
          return (
            <div className="modal sheet" onClick={() => setSheet(null)}>
              <div className="detail" onClick={(e) => e.stopPropagation()}>
                <Card card={c} size="l" tilt />
                <div className="detail-info">
                  <p className="power-line">
                    Puissance sur {laneName(sheet.li)} : <b>{p}</b>
                    <small>
                      note {c.note} → base {base}
                      {axis > 0 && ` · axe +${axis}`}
                      {home > 0 && ` · domicile +${home}`}
                      {other !== 0 && ` · effets ${other > 0 ? "+" : "−"}${Math.abs(other)}`}
                    </small>
                  </p>
                  {sheetUnit.side === 1 && <p className="muted">Carte adverse</p>}
                  {isStaged && (
                    <button className="primary" onClick={() => unstage(c.id)} disabled={revealing}>
                      Reprendre en main
                    </button>
                  )}
                  <button onClick={() => setSheet(null)}>Fermer</button>
                </div>
              </div>
            </div>
          );
        })()}

        {sheet?.kind === "terrain" && (() => {
          const l = v.lanes[sheet.li];
          const t = terrainOf(l);
          const [me, ai] = st.lanes[sheet.li];
          return (
            <div className="modal sheet" onClick={() => setSheet(null)}>
              <div className="bubble panel terrain-sheet" onClick={(e) => e.stopPropagation()}>
                {l.revealed ? (
                  <>
                    <h2>{t.name}</h2>
                    <p className="gold">{AXIS_TEXT[t.stat]}</p>
                    <p>{t.text}</p>
                    {t.sport && (
                      <p className={`home-rule s-${t.sport}`}>
                        <SportIcon sport={t.sport} /> Avantage du terrain : les athlètes {SPORT_NAMES[t.sport]} gagnent +{AFFINITY} ici.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h2>Terrain {sheet.li + 1}</h2>
                    <p>Il sera dévoilé au tour {sheet.li + 1}. D'ici là, seule la note compte.</p>
                  </>
                )}
                <p>
                  Toi <b className="me-c">{me}</b> – <b className="ai-c">{ai}</b> Adversaire
                </p>
                <button onClick={() => setSheet(null)}>Fermer</button>
              </div>
            </div>
          );
        })()}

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
