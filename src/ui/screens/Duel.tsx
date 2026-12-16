import { useState } from "react";
import { Icon } from "../icons";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { effectiveStats } from "../../game/cards";
import { aiChooseCard, aiChooseStat, aiTeam, winningStat } from "../../game/ai";
import {
  applyRound, canJoker, compare, duelResult, isOver, leaderOf, other, resolveRound, startDuel,
  type DuelState, type RoundOutcome, type Side,
} from "../../game/duel";
import { rewardFor } from "../../game/economy";
import { validateTeam } from "../../game/team";
import { LEVEL_NAMES, REWARD_OTHER, REWARD_WIN, STAT_LABELS, STAT_NAMES, WINS_NEEDED } from "../../game/constants";
import type { Card as CardT, Level, StatIndex } from "../../game/types";

interface Pending {
  playerCard: number;
  aiCard: number;
  leadStat: StatIndex;
  jokerStat?: StatIndex;
  jokerDone: boolean;
  relanceStat?: StatIndex;
  relanceDone: boolean;
}
type Phase = "pick" | "joker" | "relance" | "outcome" | "end";

export function Duel() {
  const { save, setSave, cat, rng, go } = useApp();
  const [st, setSt] = useState<DuelState | null>(null);
  const [phase, setPhase] = useState<Phase>("pick");
  const [sel, setSel] = useState<number | null>(null);
  const [aiPlan, setAiPlan] = useState<{ card: number; stat: StatIndex } | null>(null);
  const [p, setP] = useState<Pending | null>(null);
  const [outcome, setOutcome] = useState<RoundOutcome | null>(null);
  const [reward, setReward] = useState(0);
  const card = (id: number) => cat.byId.get(id)!;
  const teamOk = validateTeam(save.team, save, cat);

  // ---------- setup ----------
  if (!st) {
    return (
      <>
        <TopBar title="Duel" />
        <main className="duel-setup">
          {!teamOk.ok ? (
            <>
              <p>Ton équipe n'est pas valide : {teamOk.reason}</p>
              <button className="primary" onClick={() => go("team")}>
                Composer mon équipe
              </button>
            </>
          ) : (
            <>
              <h2>Ton équipe</h2>
              <div className="team-slots">
                {save.team.map((id) => (
                  <Card key={id} card={card(id)} size="xs" />
                ))}
              </div>
              <h2>Choisis l'adversaire</h2>
              <div className="levels">
                {([0, 1, 2] as Level[]).map((lv) => (
                  <button
                    key={lv}
                    className={`big lv${lv}`}
                    onClick={() => {
                      const ai = aiTeam(cat, lv, rng).map((c) => c.id);
                      const s = startDuel(save.team, ai, lv);
                      setSt(s);
                      beginRound(s);
                    }}
                  >
                    {LEVEL_NAMES[lv]} <small>victoire +{REWARD_WIN[lv]} pièces · défaite +{REWARD_OTHER}</small>
                  </button>
                ))}
              </div>
              <p className="hint">
                5 manches, le premier à {WINS_NEEDED} gagne. Le meneur choisit sa carte et la stat ; l'autre joue sa carte sans connaître la
                stat. Épique : <b>Relance</b> (rejouer une manche perdue sur une autre stat, 1×/duel). Mythique : <b>Joker</b> (change la stat
                après la révélation quand elle n'est pas meneuse).
              </p>
              <button onClick={() => go("team")}>Modifier l'équipe</button>
            </>
          )}
        </main>
      </>
    );
  }

  const leader = leaderOf(st);

  function beginRound(s: DuelState) {
    setSel(null);
    setP(null);
    setOutcome(null);
    setPhase("pick");
    if (leaderOf(s) === "ai") {
      const c = aiChooseCard(s.hands.ai.map(card), s.level, rng, true);
      setAiPlan({ card: c.id, stat: aiChooseStat(c) });
    } else setAiPlan(null);
  }

  /** Walk the round: Joker → first compare → Relance → final. Pauses when the player must decide. */
  function advance(q: Pending) {
    const pc = card(q.playerCard), ac = card(q.aiCard);
    const lead = leader === "player" ? pc : ac, oth = leader === "player" ? ac : pc;
    const othSide = other(leader);
    if (!q.jokerDone && canJoker(lead, oth)) {
      if (othSide === "player") {
        setP(q);
        return setPhase("joker");
      }
      q = { ...q, jokerStat: winningStat(ac, pc) ?? q.leadStat, jokerDone: true };
    }
    const first = resolveRound({ lead, other: oth, leadStat: q.leadStat, jokerStat: q.jokerStat });
    if (!q.relanceDone && first.winner !== "none") {
      const loserSide: Side = first.winner === "lead" ? othSide : leader;
      const loserCard = loserSide === "player" ? pc : ac;
      if (loserCard.rarity === 3 && !st!.relanceUsed[loserSide]) {
        if (loserSide === "player") {
          setP(q);
          return setPhase("relance");
        }
        q = { ...q, relanceStat: winningStat(ac, pc, first.stat), relanceDone: true };
      }
    }
    setP(q);
    setOutcome(resolveRound({ lead, other: oth, leadStat: q.leadStat, jokerStat: q.jokerStat, relanceStat: q.relanceStat }));
    setPhase("outcome");
  }

  function play(stat?: StatIndex) {
    if (sel === null) return;
    if (leader === "player") {
      const ac = aiChooseCard(st!.hands.ai.map(card), st!.level, rng, false);
      advance({ playerCard: sel, aiCard: ac.id, leadStat: stat!, jokerDone: false, relanceDone: false });
    } else {
      advance({ playerCard: sel, aiCard: aiPlan!.card, leadStat: aiPlan!.stat, jokerDone: false, relanceDone: false });
    }
  }

  function nextRound() {
    const s = applyRound(st!, p!.playerCard, p!.aiCard, outcome!);
    setSt(s);
    if (isOver(s)) {
      const res = duelResult(s);
      const r = rewardFor(res, s.level);
      setReward(r);
      setSave({ ...save, coins: save.coins + r, wins: save.wins + (res === "win" ? 1 : 0), losses: save.losses + (res === "loss" ? 1 : 0) });
      setPhase("end");
    } else beginRound(s);
  }

  const winnerSide = (o: RoundOutcome): Side | "none" => (o.winner === "none" ? "none" : o.winner === "lead" ? leader : other(leader));
  const statRow = (a: CardT, b: CardT, onPick?: (i: StatIndex) => void, exclude?: StatIndex, current?: StatIndex) => {
    const ea = effectiveStats(a), eb = effectiveStats(b);
    return (
      <div className="statpick">
        {STAT_NAMES.map((n, i) => (
          <button
            key={n}
            disabled={!onPick || i === exclude}
            className={`${ea[i] > eb[i] ? "win" : ea[i] < eb[i] ? "lose" : ""} ${i === current ? "current" : ""}`}
            onClick={() => onPick?.(i as StatIndex)}
          >
            <span>{n}</span>
            <b>{ea[i]}</b>
            <small>vs {eb[i]}</small>
          </button>
        ))}
      </div>
    );
  };

  const scoreBar = (
    <div className="scorebar">
      <span className="me">Toi {st.score.player}</span>
      <span className="round">
        Manche {Math.min(st.round + 1, 5)}/5 · {LEVEL_NAMES[st.level]}
      </span>
      <span className="ai">{st.score.ai} IA</span>
    </div>
  );

  // ---------- end ----------
  if (phase === "end") {
    const res = duelResult(st);
    return (
      <>
        <TopBar title="Duel" back={false} />
        <main className="duel">
          {scoreBar}
          <div className={`end-banner ${res}`}>{res === "win" ? "VICTOIRE !" : res === "loss" ? "DÉFAITE" : "MATCH NUL"}</div>
          <p className="reward">+{reward} <Icon name="coin" /></p>
          <div className="log">
            {st.log.map((l, i) => (
              <div key={i} className={`logline ${l.winner}`}>
                <span>{i + 1}.</span> {card(l.playerCard).name} vs {card(l.aiCard).name} · {STAT_LABELS[l.outcome.stat]}
                {l.outcome.joker && " · Joker"}
                {l.outcome.relance && " · Relance"} →{" "}
                <b>{l.winner === "player" ? "gagnée" : l.winner === "ai" ? "perdue" : "nulle"}</b>
              </div>
            ))}
          </div>
          <div className="row">
            <button className="primary" onClick={() => setSt(null)}>
              Rejouer
            </button>
            <button onClick={() => go("home")}>Accueil</button>
          </div>
        </main>
      </>
    );
  }

  const myHand = st.hands.player.map(card);
  const pc = p && card(p.playerCard), ac = p && card(p.aiCard);
  const shownStat: StatIndex | undefined = outcome?.stat ?? p?.leadStat;

  return (
    <>
      <TopBar title="Duel" back={false} />
      <main className="duel">
        {scoreBar}
        <div className="opponent">
          {st.hands.ai.map((id) => (
            <div key={id} className="mini-back" />
          ))}
          <span className="muted">Main de l'IA</span>
        </div>

        {phase === "pick" && (
          <div className="pickzone">
            {leader === "ai" ? (
              <p className="prompt">
                L'IA mène : elle a posé sa carte et choisi une stat secrète. <b>Choisis ta carte.</b>
              </p>
            ) : (
              <p className="prompt">
                Tu mènes : <b>choisis ta carte puis la stat</b>.
              </p>
            )}
            {sel !== null && (
              <div className="confirm">
                <Card card={card(sel)} size="m" />
                {leader === "player" ? (
                  <>
                    <p>Quelle stat ?</p>
                    <div className="statpick">
                      {STAT_NAMES.map((n, i) => (
                        <button key={n} onClick={() => play(i as StatIndex)}>
                          <span>{n}</span>
                          <b>{effectiveStats(card(sel))[i]}</b>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <button className="primary" onClick={() => play()}>
                    Jouer cette carte
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {phase !== "pick" && pc && ac && (
          <div className="arena">
            <div className={`side ${outcome && winnerSide(outcome) === "player" ? "won" : ""}`}>
              <Card card={pc} size="m" highlightStat={shownStat} />
              <span className="who">Toi</span>
            </div>
            <div className="vs">VS</div>
            <div className={`side ${outcome && winnerSide(outcome) === "ai" ? "won" : ""}`}>
              <Card card={ac} size="m" highlightStat={shownStat} />
              <span className="who">IA</span>
            </div>
          </div>
        )}

        {phase === "joker" && pc && ac && p && (
          <div className="decision">
            <p className="prompt">
              🃏 <b>Joker !</b> Ta Mythique peut changer la stat (actuelle : {STAT_LABELS[p.leadStat]}).
            </p>
            {statRow(pc, ac, (i) => advance({ ...p, jokerStat: i, jokerDone: true }), undefined, p.leadStat)}
            <button onClick={() => advance({ ...p, jokerDone: true })}>Garder {STAT_LABELS[p.leadStat]}</button>
          </div>
        )}

        {phase === "relance" && pc && ac && p && (
          <div className="decision">
            {(() => {
              const cur = resolveRound({
                lead: leader === "player" ? pc : ac, other: leader === "player" ? ac : pc, leadStat: p.leadStat, jokerStat: p.jokerStat,
              }).stat;
              return (
                <>
                  <p className="prompt">
                    ⚡ <b>Relance !</b> Ton Épique perd sur {STAT_LABELS[cur]}. Rejouer sur une autre stat (1× par duel) ?
                  </p>
                  {statRow(pc, ac, (i) => advance({ ...p, relanceStat: i, relanceDone: true }), cur, cur)}
                  <button onClick={() => advance({ ...p, relanceDone: true })}>Accepter la défaite</button>
                </>
              );
            })()}
          </div>
        )}

        {phase === "outcome" && outcome && pc && ac && (
          <div className="decision">
            <p className={`verdict ${winnerSide(outcome)}`}>
              {STAT_LABELS[outcome.stat]} : {effectiveStats(pc)[outcome.stat]} contre {effectiveStats(ac)[outcome.stat]}
              {effectiveStats(pc)[outcome.stat] === effectiveStats(ac)[outcome.stat] && compare(pc, ac, outcome.stat) !== 0 && " (départage au total)"}
              {" → "}
              <b>{winnerSide(outcome) === "player" ? "Manche gagnée !" : winnerSide(outcome) === "ai" ? "Manche perdue" : "Égalité"}</b>
            </p>
            {(outcome.joker || outcome.relance) && (
              <p className="muted">
                {outcome.joker && `Joker joué (stat changée). `}
                {outcome.relance && `Relance utilisée (${STAT_LABELS[outcome.firstStat]} → ${STAT_LABELS[outcome.stat]}).`}
              </p>
            )}
            <button className="primary" onClick={nextRound}>
              Continuer
            </button>
          </div>
        )}

        <div className="hand">
          {myHand.map((c) => (
            <div key={c.id} className={`pickable ${sel === c.id ? "picked" : ""} ${phase !== "pick" ? "locked" : ""}`}>
              <Card card={c} size="s" onClick={() => phase === "pick" && setSel(c.id)} />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
