import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon, SportIcon } from "../icons";
import { Venue } from "../Venue";
import { Facts } from "../Facts";
import { Count, SPORT_BANDS } from "../motion";
import { reducedMotion } from "../labels";
import { validateDeck } from "../../game/deck";
import { rewardFor } from "../../game/economy";
import { DECK_SIZE, LEVEL_NAMES, REWARD_OTHER, REWARD_WIN, SPORT_NAMES } from "../../game/constants";
import {
  AFFINITY, applyPlays, AXIS_BONUS, axisBonus, breakdownText, canPlay, capacityOf, endTurn, energyUsed, newMatch, playBlock, previewBreakdown,
  HAND_START, slotsOf, standing, terrainOf, TURNS, unitBreakdown, unitPower, winner,
  type Block, type Breakdown, type Match as MatchT, type Play, type Unit,
} from "../../game/match";
import { aiDeck, aiPlays } from "../../game/matchAi";
import { highlights, mvp, type Highlight } from "../../game/highlights";
import type { Card as CardT, Level } from "../../game/types";

const TUTO = [
  { t: "3 terrains", b: `La puissance d'une carte part de sa note. Chaque terrain annonce ses bonus : +${AFFINITY} pour les athlètes de son sport (pelouse, parquet, ring, cage), +${AXIS_BONUS} pour les spécialistes de sa stat (VIT, TEC ou PUI), plus sa règle. Touche une carte posée pour voir le calcul. Les terrains se dévoilent aux tours 1, 2 et 3.` },
  { t: "Les places sont comptées", b: "2 places par camp sur un terrain, 3 sur les grands terrains, 1 dans l'Octogone : 5 à 9 en tout, affichées en haut. Ton énergie = le numéro du tour (1 à 6). Touche une carte de ta main : le meilleur terrain pour elle est en jaune." },
  { t: "Gagne 2 terrains sur 3", b: "Les deux camps jouent en secret puis tout se révèle. Tant que le tour n'est pas fini, appui long sur une carte posée pour la reprendre. Après le tour 6, celui qui a le plus de puissance sur 2 terrains l'emporte." },
];

const BLOCK_TEXT: Record<Block, string> = { over: "Match terminé", notInHand: "Déjà posée", energy: "⚡ insuffisante", closed: "Terrain fermé", full: "Complet" };
const AXIS_TEXT: Record<string, string> = {
  VIT: `Axe VIT : les spécialistes VIT (VIT = leur meilleure stat) gagnent +${AXIS_BONUS}.`,
  TEC: `Axe TEC : les spécialistes TEC (TEC = leur meilleure stat) gagnent +${AXIS_BONUS}.`,
  PUI: `Axe PUI : les spécialistes PUI (PUI = leur meilleure stat) gagnent +${AXIS_BONUS}.`,
  "★": "Axe ★ : pas de bonus de stat.",
};
const placesText = (n: number) => `${n} place${n > 1 ? "s" : ""} par camp`;

/** The bonuses of a breakdown as chips ("+3 sport", "+5 VIT", "−2 Mur adverse"). */
function PartChips({ b }: { b: Breakdown }) {
  const rest = b.parts.slice(1);
  if (!rest.length && !b.double) return null;
  return (
    <span className="pchips">
      {rest.map((p) => (
        <span key={p.label} className={`pchip ${p.v < 0 ? "neg" : ""}`}>
          {p.v > 0 ? "+" : "−"}
          {Math.abs(p.v)} {p.label}
        </span>
      ))}
      {b.double && <span className="pchip">×2 finale</span>}
    </span>
  );
}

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
function UnitTile({ c, power, home, axis, staged, fresh, delay, play, onTap, onLong }: { c: CardT; power: number; home?: boolean; axis?: string; staged?: boolean; fresh?: boolean; delay?: number; play?: "actor" | "target-hit" | "target"; onTap: () => void; onLong?: () => void }) {
  const press = usePress(onTap, onLong);
  return (
    <button
      type="button"
      className={`unit r${c.rarity} ${home ? `home s-${c.sport}` : ""} ${staged ? "staged" : ""} ${fresh ? "fresh" : ""} ${play ?? ""}`}
      style={{ animationDelay: `${delay ?? 0}s` }}
      aria-label={`${c.name}, puissance ${power}, coût ${c.cost}${home ? `, sport +${AFFINITY}` : ""}${axis ? `, spécialiste ${axis} +${AXIS_BONUS}` : ""}`}
      {...press}
    >
      <img src={c.img} alt="" draggable={false} />
      <span className="ucost">{c.cost}</span>
      <span className="ubadges">
        {home && (
          <span className="uhome">
            <SportIcon sport={c.sport} />
          </span>
        )}
        {axis && <span className="uaxis">{axis[0]}</span>}
      </span>
      {power !== c.note && (
        <span className={`ufloat ${power < c.note ? "neg" : ""}`} style={{ animationDelay: `${(delay ?? 0) + 0.25}s` }}>
          {power > c.note ? "+" : "−"}
          {Math.abs(power - c.note)}
        </span>
      )}
      <Count value={power} className={`upw ${power < c.note ? "neg" : power > c.note ? "pos" : ""}`} />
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

/**
 * Pre-match broadcast: the three terrains (still hidden) slide in with their places, then the total rolls up,
 * so the player knows from the start how many cards they will really be able to put down. Tap to skip.
 */
function MatchIntro({ m, level, onDone }: { m: MatchT; level: Level; onDone: () => void }) {
  const cap = m.lanes.reduce((a, l) => a + slotsOf(l), 0);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    const a = window.setTimeout(() => setTotal(cap), reducedMotion() ? 0 : 1250);
    const b = window.setTimeout(onDone, reducedMotion() ? 2200 : 3300);
    return () => (window.clearTimeout(a), window.clearTimeout(b));
  }, [cap, onDone]);
  return (
    <div className="intro" onClick={onDone} role="dialog" aria-label={`Avant-match : ${cap} places sur les 3 terrains`}>
      <div className="intro-bands" aria-hidden="true">
        {SPORT_BANDS.map((c, i) => (
          <i key={c} style={{ background: c, animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
      <p className="intro-kicker">
        <i className="live-dot" /> Avant-match
      </p>
      <h2 className="intro-title">
        Toi <small>vs</small> {LEVEL_NAMES[level]}
      </h2>
      <div className="intro-lanes">
        {m.lanes.map((l, li) => (
          <div key={li} className="intro-lane" style={{ animationDelay: `${0.35 + li * 0.15}s` }}>
            <b>?</b>
            <span>Terrain {li + 1}</span>
            <span className="intro-slots">
              {Array.from({ length: slotsOf(l) }, (_, k) => (
                <i key={k} style={{ animationDelay: `${0.6 + li * 0.15 + k * 0.08}s` }} />
              ))}
            </span>
            <small>{slotsOf(l) > 1 ? `${slotsOf(l)} places` : "1 place"}</small>
          </div>
        ))}
      </div>
      <div className="intro-total">
        <Count value={total} ms={700} className="intro-num" />
        <span>places au total</span>
      </div>
      <p className="intro-note">
        Tu piocheras {Math.min(DECK_SIZE, HAND_START + TURNS)} cartes et auras {(TURNS * (TURNS + 1)) / 2} ⚡ : choisis qui mérite une place.
      </p>
      <p className="intro-skip">Touche pour commencer</p>
    </div>
  );
}

/** Coins roll up once the result banner is in. */
function RewardCount({ coins }: { coins: number }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => setV(coins), reducedMotion() ? 0 : 1900);
    return () => window.clearTimeout(t);
  }, [coins]);
  return <Count value={v} ms={800} />;
}

/** Lower third at the start of each turn: "TOUR 3 · 3 ⚡", and the terrain revealed this turn. */
function TurnBanner({ m, won }: { m: MatchT; won: [number, number] }) {
  const last = m.turn === TURNS;
  const lead = won[0] > won[1] ? `Tu mènes ${won[0]}–${won[1]}` : won[1] > won[0] ? `L'IA mène ${won[1]}–${won[0]}` : won[0] ? `Égalité ${won[0]}–${won[1]}` : "";
  const revealed = m.turn <= 3 ? terrainOf(m.lanes[m.turn - 1]) : null;
  return (
    <div className={`turn-banner ${last ? "last" : ""}`} key={m.turn} aria-live="polite">
      <div className="tb-main">
        <b>{last ? "Dernier tour" : `Tour ${m.turn}`}</b>
        <span>
          {m.turn} <Icon name="bolt" />
        </span>
      </div>
      {revealed && (
        <div className={`tb-sub ${revealed.sport ? `s-${revealed.sport}` : ""}`}>
          {revealed.sport && <SportIcon sport={revealed.sport} />}
          Terrain {m.turn} : {revealed.name}
        </div>
      )}
      {lead && <div className={`tb-lead ${won[0] > won[1] ? "me" : won[1] > won[0] ? "ai" : ""}`}>{lead}</div>}
    </div>
  );
}

/** Time of one "temps fort" on a terrain (ms). */
const PLAY_MS = 1050;

/**
 * The play of a terrain after the reveal: the ball (glove, ring star) leaves the card that makes the play and crosses
 * the terrain towards the other camp; "BUT !", "DUNK !", "KO !" if that camp now leads the terrain, "ARRÊT !",
 * "CONTRÉ !" if not. The caption over the terrain plate names the player and the move, from their best stat.
 */
function PlayFx({ h }: { h: Highlight }) {
  return (
    <div className={`playfx ${h.side === 0 ? "me" : "ai"} ${h.outcome} k-${h.kind} st-${h.stat}`} aria-hidden="true">
      <span className="pf-trail" />
      <span className="pf-ball">
        <SportIcon sport={h.kind} />
      </span>
      <span className="pf-burst" />
      <span className="pf-word">{h.result}</span>
      <span className="pf-cap">
        <b>{h.name}</b> {h.move}
      </span>
    </div>
  );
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
  const [tuto, setTuto] = useState(save.tuto && save.tutoV3 ? -1 : 0);
  const [reward, setReward] = useState<{ res: "win" | "loss" | "draw"; coins: number } | null>(null);
  const [intro, setIntro] = useState(false);
  const [banner, setBanner] = useState(0);
  const [act, setAct] = useState<Highlight | null>(null);
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  const deckOk = validateDeck(save.deck, save, cat);

  const start = (lv: Level) => {
    clearTimers();
    setAct(null);
    setRevealing(false);
    setLevel(lv);
    let mm = newMatch(save.deck, aiDeck(cat, lv, rng), rng);
    if (import.meta.env.DEV) {
      const forced = new URLSearchParams(location.search).get("terrains")?.split(",");
      forced?.forEach((tid, i) => mm.lanes[i] && (mm.lanes[i].tid = tid));
      if (location.search.includes("reveal")) mm.lanes.forEach((l) => (l.revealed = true));
      if (location.search.includes("fullboard")) mm = fullBoard(mm);
    }
    setM(mm);
    setIntro(true);
    setBanner(0);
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

  // A turn banner once the reveal is over (and after the pre-match intro).
  useEffect(() => {
    if (!m || m.over || revealing || intro) return;
    setBanner(m.turn);
    const t = window.setTimeout(() => setBanner(0), reducedMotion() ? 900 : 1700);
    return () => window.clearTimeout(t);
  }, [m?.turn, m?.over, revealing, intro]); // eslint-disable-line react-hooks/exhaustive-deps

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
    clearTimers();
    // cards flip in one by one, then each terrain where something was put down plays its "temps fort"
    const placed = next.events.filter((e) => e.kind === "place").length;
    const plays = reducedMotion() ? [] : highlights(m, next, cat);
    const at = 700 + placed * 260;
    plays.forEach((h, k) => timers.current.push(window.setTimeout(() => setAct(h), at + k * PLAY_MS)));
    timers.current.push(
      window.setTimeout(() => {
        setAct(null);
        setRevealing(false);
      }, at + plays.length * PLAY_MS),
    );
  };
  /** Tap on the board during the plays: skip to the end of the turn. */
  const skipPlays = () => {
    if (!revealing) return;
    clearTimers();
    setAct(null);
    setRevealing(false);
  };

  /** Lanes a hand card could go to now (with the itemised power it would have there, none on hidden terrains), or why not. */
  const options = (id: number) =>
    [0, 1, 2].map((li) => {
      const block = playBlock(m, cat, 0, staged, id, li);
      return { li, block, b: block ? null : previewBreakdown(m, cat, 0, staged, id, li) };
    });
  const laneName = (li: number) => (v.lanes[li].revealed ? terrainOf(v.lanes[li]).name : "?");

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
        axis={lane.revealed && axisBonus(c, terrainOf(lane).stat) ? terrainOf(lane).stat : undefined}
        power={unitPower(v, cat, li, u)}
        staged={isStaged}
        fresh={fresh}
        delay={(order.get(u.uid) ?? 0) * 0.26}
        play={act?.li === li ? (u.uid === act.uid ? "actor" : u.uid === act.target ? (act.outcome === "hit" ? "target-hit" : "target") : undefined) : undefined}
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
            <span>
              Tour <b>{m.over ? TURNS : m.turn}</b>/{TURNS}
            </span>
            <small className="places" aria-label={`${v.lanes.reduce((a, l) => a + l.units.filter((u) => u.side === 0).length, 0)} cartes posées sur ${capacityOf(m)} places`}>
              {v.lanes.reduce((a, l) => a + l.units.filter((u) => u.side === 0).length, 0)}/{capacityOf(m)} places
            </small>
          </span>
          <span className="score" aria-label="Terrains gagnés">
            <small>Toi</small>
            <Count value={st.won[0]} className="me" />
            <i>–</i>
            <Count value={st.won[1]} className="ai" />
            <small>IA</small>
          </span>
          <span className={`energy-orb ${left === 0 ? "empty" : ""}`} aria-label="Énergie restante">
            <Icon name="bolt" />
            <Count value={m.over ? 0 : left} ms={250} />
          </span>
        </div>
        <p className="sr-only" aria-live="polite">
          {act ? `${act.name} ${act.move} : ${act.result}` : ""}
        </p>
        <div className={`lanes ${act ? "has-play" : ""}`} onClickCapture={(e) => {
          if (act) {
            e.stopPropagation();
            skipPlays();
          }
        }}>
          {v.lanes.map((l, li) => {
            const t = terrainOf(l);
            const [me, ai] = st.lanes[li];
            const slots = slotsOf(l);
            const mine = l.units.filter((u) => u.side === 0);
            const theirs = l.units.filter((u) => u.side === 1);
            const kind = l.revealed ? (t.sport ?? "neutral") : "hidden";
            const verdict = m.over && !revealing ? (me > ai ? "won" : ai > me ? "lost" : "tied") : "";
            return (
              <div key={li} className={`lane l-${kind} ${l.revealed ? `lt-${l.tid}` : ""} ${verdict} ${act?.li === li ? `playing ${act.side === 0 ? "by-me" : "by-ai"} ${act.outcome}` : ""}`} style={{ ["--d" as string]: `${li * 0.4}s` }}>
                <Venue key={`${l.tid}-${l.revealed}`} kind={kind} tid={l.revealed ? l.tid : undefined} />
                {act?.li === li && <PlayFx key={`${m.turn}-${act.uid}`} h={act} />}
                <div className="side ai">
                  {theirs.map((u) => tile(li, u))}
                  {Array.from({ length: Math.max(0, slots - theirs.length) }, (_, i) => (
                    <i key={i} className="slot" />
                  ))}
                </div>
                <button
                  type="button"
                  key={`plate-${l.revealed}`}
                  className={`terrain ${l.revealed ? `t-${t.sport ?? "neutral"} flipin` : "hidden"}`}
                  onClick={() => setSheet({ kind: "terrain", li })}
                >
                  {verdict && <span className={`stamp ${verdict}`}>{verdict === "won" ? "Gagné" : verdict === "lost" ? "Perdu" : "Égalité"}</span>}
                  <span className={`lp ai ${ai > me ? "lead" : ""}`} aria-label="Score adverse">
                    <Count value={ai} />
                  </span>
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
                        {t.stat !== "★" && <span className="tax-b">+{AXIS_BONUS}</span>}
                      </span>
                      <span className="trule">{t.short}</span>
                    </>
                  ) : (
                    <>
                      <span className="tname">?</span>
                      <span className="trule">Dévoilé au tour {li + 1}</span>
                    </>
                  )}
                  <span className={`lp me ${me > ai ? "lead" : ""}`} aria-label="Ton score">
                    <Count value={me} />
                  </span>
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
                    {(() => {
                      const opts = options(c.id);
                      // only the best revealed terrain is highlighted (first one on a tie)
                      const best = opts.reduce<(typeof opts)[number] | null>((a, o) => (o.b && (!a || o.b.total > a.b!.total) ? o : a), null);
                      return opts.map((o) => {
                        const hidden = !v.lanes[o.li].revealed;
                        const cls = o.block ? "" : hidden ? "hidden-pick" : o === best ? "primary" : "";
                        return (
                          <button key={o.li} className={`pick ${cls}`} disabled={!!o.block || busy} onClick={() => play(c.id, o.li)}>
                            <span className="lp-main">
                              <span className="lp-name">{hidden ? "?" : laneName(o.li)}</span>
                              {o.block ? (
                                <span className="lp-val">{BLOCK_TEXT[o.block]}</span>
                              ) : hidden ? (
                                <span className="lp-val">Dévoilé au tour {o.li + 1}</span>
                              ) : (
                                <span className="lp-val">
                                  <b>{o.b!.total}</b>
                                </span>
                              )}
                            </span>
                            {o.b && <PartChips b={o.b} />}
                          </button>
                        );
                      });
                    })()}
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
          const bd = unitBreakdown(v, cat, sheet.li, sheetUnit);
          const isStaged = sheetUnit.side === 0 && sheetUnit.uid >= m.uid;
          return (
            <div className="modal sheet" onClick={() => setSheet(null)}>
              <div className="detail" onClick={(e) => e.stopPropagation()}>
                <Card card={c} size="l" tilt />
                <div className="detail-info">
                  <p className="power-line">
                    Puissance sur {lane.revealed ? laneName(sheet.li) : `le terrain ${sheet.li + 1}`} : <b>{bd.total}</b>
                    <small className="calc">{breakdownText(bd)}</small>
                  </p>
                  <Facts c={c} compact />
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
                    <p className="muted">{placesText(slotsOf(l))}.</p>
                    {t.sport && (
                      <p className={`home-rule s-${t.sport}`}>
                        <SportIcon sport={t.sport} /> Avantage du terrain : les athlètes {SPORT_NAMES[t.sport]} gagnent +{AFFINITY} ici.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h2>Terrain {sheet.li + 1}</h2>
                    <p>Il sera dévoilé au tour {sheet.li + 1}. D'ici là, aucun bonus ne s'y applique.</p>
                    <p className="muted">{placesText(slotsOf(l))}.</p>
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

        {intro && <MatchIntro m={m} level={level} onDone={() => setIntro(false)} />}
        {!intro && banner > 0 && banner === m.turn && !m.over && <TurnBanner m={m} won={st.won} />}

        {tuto >= 0 && !intro && (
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
                    setSave({ ...save, tuto: true, tutoV3: true });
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
              <div className={`end-banner ${reward.res}`}>
                <span className="eb-bands" aria-hidden="true">
                  {SPORT_BANDS.map((c, i) => (
                    <i key={c} style={{ background: c, animationDelay: `${1.45 + i * 0.05}s` }} />
                  ))}
                </span>
                <span className="eb-text">{reward.res === "win" ? "VICTOIRE" : reward.res === "loss" ? "DÉFAITE" : "MATCH NUL"}</span>
              </div>
              <p className="muted">
                Terrains {st.won[0]} – {st.won[1]} · puissance totale {st.total[0]} – {st.total[1]}
              </p>
              {(() => {
                const side = reward.res === "loss" ? 1 : 0;
                const best = mvp(m, cat, side);
                if (!best) return null;
                const c = cat.byId.get(best.id)!;
                return (
                  <div className={`mvp ${side ? "ai" : "me"}`}>
                    <img src={c.img} alt="" />
                    <div>
                      <small>MVP du match{side ? " · adversaire" : ""}</small>
                      <b>{c.name}</b>
                      <span>
                        {best.power} de puissance · {terrainOf(m.lanes[best.li]).name}
                      </span>
                      {c.facts?.[0] && <em>{c.facts[0]}</em>}
                    </div>
                  </div>
                );
              })()}
              <p className="reward">
                +<RewardCount coins={reward.coins} /> <Icon name="coin" />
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
