import { Facts } from "../Facts";
import { useMemo, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon } from "../icons";
import { autoDeck, cardValue, ownedCards, validateDeck } from "../../game/deck";
import { DECK_SIZE, SPORT_NAMES } from "../../game/constants";
import { capacityRange } from "../../game/terrains";
import { HAND_START, TURNS } from "../../game/match";
import type { Card as CardT, Sport } from "../../game/types";

export function Deck() {
  const { save, setSave, cat, go } = useApp();
  const [sport, setSport] = useState<Sport | "all">("all");
  const [zoom, setZoom] = useState<CardT | null>(null);
  const deck = save.deck.filter((id) => save.owned[id]);
  const inDeck = new Set(deck);
  const v = validateDeck(deck, save, cat);
  const setDeck = (d: number[]) => setSave({ ...save, deck: d });
  const deckCards = deck.map((id) => cat.byId.get(id)!).sort((a, b) => a.cost - b.cost || b.rarity - a.rarity);
  const curve = [1, 2, 3, 4, 5, 6].map((k) => deckCards.filter((c) => c.cost === k).length);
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
            <b className={v.ok ? "ok" : "ko"}>
              {deck.length}/{DECK_SIZE} cartes
            </b>
            <div className="curve" title="Courbe d'énergie">
              {curve.map((n, i) => (
                <div key={i} className="cbar">
                  <i style={{ height: `${Math.min(100, n * 20)}%` }} />
                  <span>{i + 1}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setDeck(autoDeck(ownedCards(save, cat)))}>
              <Icon name="spark" /> Deck auto
            </button>
          </div>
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
            <button key={s} className={`chip ${sport === s ? "on" : ""}`} onClick={() => setSport(s)}>
              {s === "all" ? "Tous" : SPORT_NAMES[s]}
            </button>
          ))}
        </div>
        <p className="hint">Touche une carte pour l'ajouter ou la retirer, appui long pour la voir en grand.</p>
        <div className="grid">
          {pool.map((c) => (
            <div
              key={c.id}
              className={`pickable ${inDeck.has(c.id) ? "picked" : ""} ${!inDeck.has(c.id) && deck.length >= DECK_SIZE ? "locked" : ""}`}
              onContextMenu={(e) => (e.preventDefault(), setZoom(c))}
            >
              <Card card={c} size="xs" onClick={() => toggle(c)} />
              <button className="info-btn" onClick={() => setZoom(c)} aria-label={`Voir ${c.name}`}>
                i
              </button>
            </div>
          ))}
        </div>
        {zoom && (
          <div className="modal" onClick={() => setZoom(null)}>
            <div className="detail" onClick={(e) => e.stopPropagation()}>
              <Card card={zoom} size="l" tilt />
              <div className="detail-info">
                {zoom.ability && (
                  <p>
                    <b className="gold">{zoom.ability.name}</b> — {zoom.ability.text}
                  </p>
                )}
                <Facts c={zoom} />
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
