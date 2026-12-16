import { useEffect, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon } from "../icons";
import { todayLocal } from "../../game/economy";
import { validateDeck } from "../../game/deck";
import { TERRAINS } from "../../game/terrains";
import { LEVEL_NAMES, SPORT_NAMES } from "../../game/constants";
import { CAREER, nextRound, ROUND_BY_ID, ROUND_NAMES, themeStar } from "../../game/career";
import { missionDef, missionText } from "../../game/missions";
import { Ticker } from "../motion";

function untilMidnight() {
  const n = new Date();
  const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.floor((m.getTime() - n.getTime()) / 1000);
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}min`;
}

/** The name on the back of the jersey: last word, skipping suffixes ("Vinícius Júnior" → "Vinícius"). */
function jerseyName(name: string) {
  const w = name.split(/\s+/).filter(Boolean);
  while (w.length > 1 && /^(jr\.?|júnior|junior|ii|iii|sr\.?)$/i.test(w[w.length - 1])) w.pop();
  return w[w.length - 1] ?? name;
}

/**
 * Home, built like the opening of a sports night on TV: the player's star card under the spotlight with their name
 * printed huge behind it, then "tonight's" fixture (the next Career round), the quick actions, today's missions.
 */
export function Home() {
  const { save, cat, go, playRound } = useApp();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const deckOk = validateDeck(save.deck, save, cat).ok;
  const best = Object.keys(save.owned)
    .map((id) => cat.byId.get(+id)!)
    .sort((a, b) => b.rarity - a.rarity || b.note - a.note)[0];
  const n = save.unopened.length;
  const ready = save.lastDaily !== todayLocal();
  const owned = Object.keys(save.owned).length;
  const next = nextRound(save);
  const nx = next ? ROUND_BY_ID.get(next.id)! : null;
  const face = nx ? themeStar(cat, nx.r) : undefined;
  const missions = save.missions?.day === todayLocal() ? save.missions : undefined;
  const doneCount = missions?.list.filter((x) => x.done).length ?? 0;
  // terrain of the day: a tip that changes daily
  const day = Math.floor(Date.now() / 86_400_000);
  const tip = TERRAINS[day % TERRAINS.length];
  const news = [
    best ? `Ta star : ${best.name}, ${best.note}` : "",
    n ? `${n} pack${n > 1 ? "s" : ""} à ouvrir` : `Prochain pack gratuit dans ${untilMidnight()}`,
    `Collection : ${owned} cartes sur ${cat.cards.length}`,
    `Bilan : ${save.wins} victoire${save.wins > 1 ? "s" : ""}, ${save.losses} défaite${save.losses > 1 ? "s" : ""}`,
    `Terrain du jour : ${tip.name}${tip.sport ? ` (${SPORT_NAMES[tip.sport]})` : ""}, ${tip.short.charAt(0).toLowerCase()}${tip.short.slice(1)}`,
  ].filter(Boolean);
  const name = best ? jerseyName(best.name) : "";
  return (
    <>
      <TopBar back={false} />
      <main className="home">
        <section className="hero" aria-label={best ? `Ta meilleure carte : ${best.name}` : undefined}>
          {best && (
            <p className="hero-name" aria-hidden="true" style={{ ["--len" as string]: Math.max(5, name.length) }}>
              {name}
            </p>
          )}
          <div className="spot" />
          {best && <Card card={best} size="m" tilt showcase />}
          <p className={`daily ${ready ? "ready" : ""}`}>
            <Icon name="pack" />
            {ready ? "Pack gratuit du jour disponible" : `Prochain pack gratuit dans ${untilMidnight()}`}
          </p>
        </section>

        {nx ? (
          <section className={`tonight s-${nx.t.sport ?? "all"}`} aria-label="Prochain match de Carrière">
            <span className="tv-face">{face && <img src={face.img} alt="" />}</span>
            <div className="tv-info">
              <p className="tv-what">
                Carrière, {nx.t.name}
              </p>
              <h2>
                {ROUND_NAMES[nx.ri]} contre {nx.r.name}
              </h2>
              <p className="tv-meta">
                IA {LEVEL_NAMES[nx.r.level].toLowerCase()}, +{nx.r.coins} <Icon name="coin" />
                {nx.ri === nx.t.rounds.length - 1 && <> et {nx.t.prizeText}</>}
              </p>
            </div>
            <button className="primary tv-go" disabled={!deckOk} onClick={() => playRound(nx.r.id)}>
              Jouer
            </button>
          </section>
        ) : (
          <section className="tonight s-all done" aria-label="Carrière">
            <span className="tv-face cup">
              <Icon name="trophy" />
            </span>
            <div className="tv-info">
              <p className="tv-what">Carrière</p>
              <h2>Les {CAREER.length} tournois sont gagnés</h2>
              <p className="tv-meta">Rejoue une manche quand tu veux.</p>
            </div>
            <button className="tv-go" onClick={() => go("career")}>
              Voir
            </button>
          </section>
        )}
        {!deckOk && (
          <button className="deck-warn" onClick={() => go("deck")}>
            <Icon name="deck" /> Compose ton deck de 12 cartes pour jouer
          </button>
        )}

        <div className="quick">
          <button className="big quick-match" onClick={() => go("duel")}>
            <Icon name="play" />
            <span>
              Match rapide
              <small>Contre l'IA, au niveau de ton choix</small>
            </span>
          </button>
          <button className={`big quick-packs ${n ? "glow" : ""}`} disabled={!n} onClick={() => go("open")}>
            <Icon name="pack" />
            <span>
              {n ? `Ouvrir ${n > 1 ? `mes ${n} packs` : "mon pack"}` : "Aucun pack"}
              <small>{n ? "5 cartes par pack" : `Prochain dans ${untilMidnight()}`}</small>
            </span>
          </button>
        </div>
        <button className="to-career" onClick={() => go("career")}>
          <Icon name="bracket" /> Tous les tournois de la Carrière
        </button>

        {missions && (
          <section className="missions" aria-labelledby="ms-title">
            <div className="ms-head">
              <h2 id="ms-title" className="plate-h">
                Missions du jour
              </h2>
              <span className="ms-count" aria-label={`${doneCount} réussies sur ${missions.list.length}`}>
                {missions.list.map((x, i) => (
                  <i key={i} className={x.done ? "on" : ""} />
                ))}
              </span>
            </div>
            <ul>
              {missions.list.map((x) => {
                const d = missionDef(x);
                return (
                  <li key={x.id} className={x.done ? "done" : ""}>
                    <span className="ms-mark">
                      <Icon name={x.done ? "check" : "target"} />
                    </span>
                    <span className="ms-text">
                      {missionText(x)}
                      {d.target > 1 && !x.done && (
                        <span className="ms-bar" aria-label={`${x.prog} sur ${d.target}`}>
                          <i style={{ width: `${(100 * x.prog) / d.target}%` }} />
                        </span>
                      )}
                    </span>
                    <span className="ms-coins">
                      +{d.coins} <Icon name="coin" />
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className={`ms-bonus ${missions.bonus ? "got" : ""}`}>
              <Icon name="pack" />
              {missions.bonus ? "Pack Standard bonus gagné. Nouvelles missions demain." : "Réussis les 3 : un Pack Standard en plus."}
            </p>
          </section>
        )}

        <nav className="dock" aria-label="Menu">
          <button onClick={() => go("deck")}>
            <Icon name="deck" />
            Deck
          </button>
          <button onClick={() => go("collection")}>
            <Icon name="cards" />
            Collection
          </button>
          <button onClick={() => go("shop")}>
            <Icon name="shop" />
            Boutique
          </button>
        </nav>
        <Ticker items={news} />
      </main>
    </>
  );
}
