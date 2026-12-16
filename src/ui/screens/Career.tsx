import { useEffect, useRef } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Icon } from "../icons";
import { beaten, CAREER, canPlayRound, isOpen, nextRound, ROUND_BY_ID, ROUND_NAMES, themeStar } from "../../game/career";
import { LEVEL_NAMES } from "../../game/constants";
import { validateDeck } from "../../game/deck";

/**
 * Career: six tournaments one under the other, each drawn as a broadcast bracket (quart → demi → finale) with the
 * face of each opponent's star. The tournament in progress is scrolled into view; the next round is the only lit node.
 */
export function Career() {
  const { save, cat, go, playRound } = useApp();
  const won = beaten(save);
  const next = nextRound(save);
  const total = CAREER.reduce((a, t) => a + t.rounds.length, 0);
  const done = CAREER.reduce((a, t) => a + t.rounds.filter((r) => won.has(r.id)).length, 0);
  const deckOk = validateDeck(save.deck, save, cat).ok;
  const current = useRef<HTMLElement | null>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "center" });
  }, []);
  const nx = next ? ROUND_BY_ID.get(next.id)! : null;

  return (
    <>
      <TopBar title="Carrière" />
      <main className="career">
        <header className="car-head">
          <div className="car-strip" role="img" aria-label={`${done} manches gagnées sur ${total}`}>
            {CAREER.map((t) => (
              <span key={t.id} className={`cs-t s-${t.sport ?? "all"}`}>
                {t.rounds.map((r) => (
                  <i key={r.id} className={won.has(r.id) ? "won" : r.id === next?.id ? "now" : ""} />
                ))}
              </span>
            ))}
          </div>
          <p className="car-sum">
            <b>{done}</b> manche{done > 1 ? "s" : ""} gagnée{done > 1 ? "s" : ""} sur {total}
          </p>
          {nx && (
            <p className="car-next">
              Prochain match : {nx.t.name}, {ROUND_NAMES[nx.ri].toLowerCase()} contre <b>{nx.r.name}</b>
            </p>
          )}
          {!next && <p className="car-next">Carrière terminée. Rejoue n'importe quelle manche pour le plaisir (et les pièces).</p>}
          {!deckOk && (
            <button className="primary" onClick={() => go("deck")}>
              <Icon name="deck" /> Compose d'abord ton deck
            </button>
          )}
        </header>

        {CAREER.map((t, ti) => {
          const open = isOpen(save, ti);
          const final = t.rounds[t.rounds.length - 1];
          const champion = won.has(final.id);
          const isCurrent = !!nx && nx.ti === ti;
          return (
            <section
              key={t.id}
              ref={isCurrent ? current : undefined}
              className={`tourney s-${t.sport ?? "all"} ${open ? "open" : "locked"} ${champion ? "champion" : ""} ${isCurrent ? "current" : ""}`}
              aria-label={t.name}
            >
              <div className="tn-head">
                <span className="tn-num" aria-hidden="true">{ti + 1}</span>
                <div className="tn-title">
                  <h2>{t.name}</h2>
                  <p>{t.blurb}</p>
                </div>
                {champion && (
                  <span className="tn-cup" title="Tournoi remporté">
                    <Icon name="trophy" />
                  </span>
                )}
              </div>
              {open ? (
                <ol className="bracket">
                  {t.rounds.map((r, ri) => {
                    const state = won.has(r.id) ? "won" : canPlayRound(save, r.id) ? "next" : "locked";
                    const star = themeStar(cat, r);
                    return (
                      <li key={r.id} className={`node ${state} ${ri === t.rounds.length - 1 ? "final" : ""}`}>
                        <button
                          type="button"
                          disabled={state === "locked" || !deckOk}
                          onClick={() => playRound(r.id)}
                          aria-label={`${ROUND_NAMES[ri]} contre ${r.name}, niveau ${LEVEL_NAMES[r.level]}${state === "won" ? ", gagnée" : state === "locked" ? ", verrouillée" : ""}`}
                        >
                          <small className="nd-round">{ROUND_NAMES[ri]}</small>
                          <span className="nd-face">
                            {star && <img src={star.img} alt="" loading="lazy" />}
                            {state === "won" && (
                              <span className="nd-badge won">
                                <Icon name="check" />
                              </span>
                            )}
                            {state === "locked" && (
                              <span className="nd-badge">
                                <Icon name="lock" />
                              </span>
                            )}
                          </span>
                          <b className="nd-name">{r.name}</b>
                          <span className="nd-lv">IA {LEVEL_NAMES[r.level].toLowerCase()}</span>
                          {state === "next" ? (
                            <span className="nd-cta">Jouer</span>
                          ) : (
                            <span className="nd-coins">
                              {state === "won" ? "Gagnée" : <>+{r.coins} <Icon name="coin" /></>}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="tn-lock">
                  <Icon name="lock" /> Gagne la finale contre {CAREER[ti - 1].rounds[CAREER[ti - 1].rounds.length - 1].name} pour ouvrir ce tournoi.
                </p>
              )}
              <p className="tn-prize">
                <Icon name="pack" />
                <span>
                  {champion ? "Remporté : " : "Au vainqueur : "}
                  {t.prizeText}
                </span>
              </p>
            </section>
          );
        })}
      </main>
    </>
  );
}
