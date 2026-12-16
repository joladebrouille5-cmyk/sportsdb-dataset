import { Facts } from "../Facts";
import { useMemo, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { useDismiss } from "../a11y";
import { Icon } from "../icons";
import { autoDeck, cardValue, completeDeck, CURVE, deckAdvice, deckProfile, ownedCards, validateDeck, WEAK_STAT } from "../../game/deck";
import { StatStrip } from "../StatStrip";
import { DUO, isDuo, linksOf } from "../../game/links";
import { Links } from "../Links";
import { DECK_SIZE, SPORT_NAMES, STAT_LABELS, STAT_NAMES } from "../../game/constants";
import { capacityRange } from "../../game/terrains";
import { HAND_START, TURNS } from "../../game/match";
import type { Card as CardT, Sport } from "../../game/types";

export function Deck() {
  const { save, setSave, cat, go } = useApp();
  const [sport, setSport] = useState<Sport | "all">("all");
  const [zoom, setZoom] = useState<CardT | null>(null);
  useDismiss(zoom ? () => setZoom(null) : null);
  const deck = save.deck.filter((id) => save.owned[id]);
  const inDeck = new Set(deck);
  const v = validateDeck(deck, save, cat);
  const setDeck = (d: number[]) => setSave({ ...save, deck: d });
  const deckCards = deck.map((id) => cat.byId.get(id)!).sort((a, b) => a.cost - b.cost || b.rarity - a.rarity);
  const curve = [1, 2, 3, 4, 5, 6].map((k) => deckCards.filter((c) => c.cost === k).length);
  // one row per card: the scale grows only when a cost holds more than 4 cards
  const scale = Math.max(4, ...curve, ...Object.values(CURVE));
  const advice = deckAdvice(deckCards, ownedCards(save, cat));
  const profile = deckProfile(deckCards);
  // duos: the ones already in the deck, and the partners the player owns but left out
  const duos = deckCards.flatMap((c) => linksOf(c.id).filter((x) => x.link.kind === "duo" && inDeck.has(x.other) && c.id < x.other).map((x) => x.link));
  const missing = deckCards.flatMap((c) =>
    linksOf(c.id)
      .filter((x) => x.link.kind === "duo" && !inDeck.has(x.other) && save.owned[x.other])
      .map((x) => ({ have: c.name, add: cat.byId.get(x.other)!.name, id: x.other })),
  ).filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i);
  // What a match allows: places on the 3 terrains, cards drawn, energy over the 6 turns.
  const cap = capacityRange();
  const drawn = Math.min(DECK_SIZE, HAND_START + TURNS);
  const energy = (TURNS * (TURNS + 1)) / 2;
  const avgCost = deckCards.length ? deckCards.reduce((a, c) => a + c.cost, 0) / deckCards.length : 0;
  const playable = avgCost ? Math.min(cap.avg, drawn, Math.floor(energy / avgCost)) : 0;
  const pool = useMemo(
    () =>
      ownedCards(save, cat)
        .filter((c) => sport === "all" || c.sport === sport)
        .sort((a, b) => a.cost - b.cost || cardValue(b) - cardValue(a)),
    [save, cat, sport],
  );
  const toggle = (c: CardT) => {
    if (inDeck.has(c.id)) setDeck(deck.filter((id) => id !== c.id));
    else if (deck.length < DECK_SIZE) setDeck([...deck, c.id]);
  };
  return (
    <>
      <TopBar title="Mon deck" />
      <main className="deckscreen">
        <section className="panel deckbox">
          <div className="deckhead">
            <p className={`dk-count ${v.ok ? "ok" : "ko"}`}>
              <b>{deck.length}</b>
              <span>sur {DECK_SIZE} cartes</span>
            </p>
            <div className="dk-actions">
              {deck.length < DECK_SIZE && (
                <button onClick={() => setDeck(completeDeck(deck, ownedCards(save, cat)))}>
                  <Icon name="spark" /> Compléter
                </button>
              )}
              <button onClick={() => setDeck(autoDeck(ownedCards(save, cat)))}>Deck auto</button>
            </div>
          </div>
          <figure className="curve-chart" style={{ ["--n" as string]: scale }}>
            <figcaption>
              Courbe d'énergie <small>une case par carte, le pointillé marque la cible conseillée</small>
            </figcaption>
            <div className="cc-plot" aria-hidden="true">
              {curve.map((n, i) => (
                <div key={i} className="cc-col" title={`Coût ${i + 1} : ${n} carte${n > 1 ? "s" : ""}, cible ${CURVE[i + 1]}`}>
                  <span className="cc-stack">
                    {Array.from({ length: n }, (_, k) => (
                      <i key={k} className={k >= CURVE[i + 1] ? "over" : ""} />
                    ))}
                  </span>
                  <span className="cc-target" style={{ ["--t" as string]: CURVE[i + 1] }} />
                  <span className="cc-x">
                    <Icon name="bolt" />
                    {i + 1}
                  </span>
                </div>
              ))}
            </div>
            <table className="sr-only">
              <caption>Cartes par coût d'énergie</caption>
              <thead>
                <tr>
                  <th>Coût</th>
                  <th>Cartes</th>
                  <th>Cible</th>
                </tr>
              </thead>
              <tbody>
                {curve.map((n, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{n}</td>
                    <td>{CURVE[i + 1]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </figure>
          {profile && (
            <figure className="deck-profile">
              <figcaption>
                Ton deck selon le terrain <small>moyenne de tes cartes ; un terrain VIT se joue sur la Vitesse, etc.</small>
              </figcaption>
              <div className="dp-cells">
                <span className="dp-cell" title="Terrains « note » et terrains cachés : la note compte">
                  <small>Note</small>
                  <b>{profile.note}</b>
                  <i>terrains note</i>
                </span>
                {STAT_NAMES.map((k) => (
                  <span key={k} className={`dp-cell stat ${profile.avg[k] <= profile.note - WEAK_STAT ? "weak" : ""}`} title={`Terrains ${k} : la ${STAT_LABELS[k]} compte`}>
                    <small>{k}</small>
                    <b>{profile.avg[k]}</b>
                    <i>
                      {profile.best[k]} spécialiste{profile.best[k] > 1 ? "s" : ""}
                    </i>
                  </span>
                ))}
              </div>
            </figure>
          )}
          {(advice.length > 0 || duos.length > 0 || missing.length > 0) && (
            <ul className="advice">
              {advice.map((a) => (
                <li key={a.text} className={`ad-${a.level}`}>
                  <Icon name={a.level === "warn" ? "whistle" : "check"} />
                  <span>{a.text}</span>
                </li>
              ))}
              {duos.map((l) => (
                <li key={`${l.a}-${l.b}`} className="ad-duo">
                  <Icon name="spark" />
                  <span>
                    <b>Duo</b> {l.names[0]} et {l.names[1]} : +{DUO} chacun s'ils jouent sur le même terrain.
                  </span>
                </li>
              ))}
              {missing.slice(0, 2).map((x) => (
                <li key={x.id} className="ad-hint">
                  <Icon name="spark" />
                  <span>
                    Tu as {x.add} : avec {x.have}, ça fait un duo (+{DUO} chacun).
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="match-facts" aria-label="Ce que permet un match">
            <span>
              <b>{cap.min} à {cap.max}</b> places
              <small>{cap.avg} en moyenne</small>
            </span>
            <span>
              <b>{drawn}</b> cartes piochées
              <small>sur {DECK_SIZE}</small>
            </span>
            <span>
              <b>{energy}</b> ⚡ en {TURNS} tours
              <small>{playable ? `≈ ${playable} cartes posées` : "—"}</small>
            </span>
          </div>
          <div className="deckgrid">
            {deckCards.map((c) => (
              <Card key={c.id} card={c} size="xs" onClick={() => toggle(c)} />
            ))}
            {Array.from({ length: Math.max(0, DECK_SIZE - deck.length) }, (_, i) => (
              <div key={i} className="slot xs" />
            ))}
          </div>
          <p className="hint">{v.ok ? "Deck prêt. Touche une carte du deck pour la retirer." : v.reason}</p>
          {v.ok && (
            <button className="primary big" onClick={() => go("duel")}>
              <Icon name="play" /> Jouer
            </button>
          )}
        </section>
        <div className="chips">
          {(["all", "foot", "basket", "mma", "catch"] as const).map((s) => (
            <button key={s} className={`chip ${s === "all" ? "" : `sc-${s}`} ${sport === s ? "on" : ""}`} aria-pressed={sport === s} onClick={() => setSport(s)}>
              {s === "all" ? "Tous" : SPORT_NAMES[s]}
            </button>
          ))}
        </div>
        <p className="hint">Touche une carte pour l'ajouter ou la retirer, appui long pour la voir en grand.</p>
        <div className="grid">
          {pool.map((c) => (
            <div
              key={c.id}
              className={`pickable ${inDeck.has(c.id) ? "picked" : ""} ${!inDeck.has(c.id) && deck.length >= DECK_SIZE ? "locked" : ""} ${!inDeck.has(c.id) && deck.some((id) => isDuo(id, c.id)) ? "duo-hint" : ""}`}
              onContextMenu={(e) => (e.preventDefault(), setZoom(c))}
            >
              <Card card={c} size="xs" onClick={() => toggle(c)} />
              <StatStrip c={c} best className="mini" />
              <button className="info-btn" onClick={() => setZoom(c)} aria-label={`Voir ${c.name}`}>
                i
              </button>
            </div>
          ))}
        </div>
        {zoom && (
          <div className="modal" role="dialog" aria-modal="true" aria-label={`${zoom.name}, détail`} onClick={() => setZoom(null)}>
            <div className="detail" onClick={(e) => e.stopPropagation()}>
              <Card card={zoom} size="l" tilt />
              <div className="detail-info">
                {zoom.ability && (
                  <p>
                    <b className="gold">{zoom.ability.name}</b> : {zoom.ability.text}
                  </p>
                )}
                <Facts c={zoom} />
                <Links c={zoom} />
                {zoom.bio && <p className="bio">{zoom.bio}</p>}
                <button onClick={() => setZoom(null)}>Fermer</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
