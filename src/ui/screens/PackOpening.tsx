import { useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { PackArt } from "./PackArt";
import { openPack } from "../../game/packs";
import { addCards, type AddResult } from "../../game/economy";
import { RARITY_NAMES } from "../../game/constants";
import type { Card as CardT } from "../../game/types";

export function PackOpening() {
  const { save, setSave, cat, rng, go } = useApp();
  const [opened, setOpened] = useState<{ cards: CardT[]; results: AddResult[] } | null>(null);
  const [flipped, setFlipped] = useState<boolean[]>([]);
  const [tearing, setTearing] = useState(false);
  const [zoom, setZoom] = useState<CardT | null>(null);
  const next = save.unopened[0];

  const tear = () => {
    if (!next || tearing) return;
    setTearing(true);
    setTimeout(() => {
      const r = openPack(next.kind, save, cat, rng, next.sport);
      const a = addCards({ ...r.save, unopened: save.unopened.slice(1) }, r.cards.map((c) => c.id), cat);
      setSave(a.save); // persisted immediately: reloading cannot re-roll a pack
      // reveal order: lowest rarity first, biggest last
      const order = r.cards.map((c, i) => i).sort((i, j) => r.cards[i].rarity - r.cards[j].rarity);
      setOpened({ cards: order.map((i) => r.cards[i]), results: order.map((i) => a.results[i]) });
      setFlipped(r.cards.map(() => false));
      setTearing(false);
    }, 700);
  };

  const flip = (i: number) => setFlipped((f) => f.map((x, j) => (j === i ? true : x)));
  const allFlipped = flipped.length > 0 && flipped.every(Boolean);

  if (!opened)
    return (
      <>
        <TopBar title="Ouverture" />
        <main className="opening">
          {next ? (
            <>
              <p className="hint">Touche le pack pour l'ouvrir · {save.unopened.length} pack(s) en attente</p>
              <PackArt kind={next.kind} sport={next.sport} torn={tearing} onClick={tear} />
            </>
          ) : (
            <>
              <p>Plus de pack à ouvrir.</p>
              <button className="primary" onClick={() => go("shop")}>
                🛒 Boutique
              </button>
            </>
          )}
        </main>
      </>
    );

  const newCount = opened.results.filter((r) => r.isNew).length;
  const dust = opened.results.reduce((a, r) => a + r.dust, 0);
  return (
    <>
      <TopBar title="Ouverture" />
      <main className="opening">
        <div className="reveal">
          {opened.cards.map((c, i) => (
            <div
              key={i}
              className={`flip ${flipped[i] ? "flipped" : ""} glow-r${c.rarity} ${flipped[i] && c.rarity >= 3 ? "burst" : ""}`}
              onClick={() => (flipped[i] ? setZoom(c) : flip(i))}
              style={{ animationDelay: `${i * 0.08}s` }}
            >
              <div className="inner">
                <div className="face back">
                  <Card card={c} faceDown size="s" />
                </div>
                <div className="face front">
                  <Card card={c} size="s" />
                  {flipped[i] && (
                    <span className={`tag ${opened.results[i].isNew ? "new" : "dup"}`}>
                      {opened.results[i].isNew ? "NOUVEAU" : `+${opened.results[i].dust} ✨`}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {!allFlipped ? (
          <button onClick={() => setFlipped(flipped.map(() => true))}>Tout retourner</button>
        ) : (
          <div className="summary">
            <p>
              <b>{newCount}</b> nouvelle(s) carte(s){dust > 0 && <> · poussière <b>+{dust} ✨</b></>} · meilleure :{" "}
              <b>{RARITY_NAMES[opened.cards[opened.cards.length - 1].rarity]}</b>
            </p>
            <div className="row">
              {save.unopened.length > 0 && (
                <button className="primary glow" onClick={() => setOpened(null)}>
                  Pack suivant ({save.unopened.length})
                </button>
              )}
              <button onClick={() => go("collection")}>📚 Collection</button>
              <button onClick={() => go("home")}>Accueil</button>
            </div>
          </div>
        )}
        {zoom && (
          <div className="modal" onClick={() => setZoom(null)}>
            <Card card={zoom} size="l" tilt />
          </div>
        )}
      </main>
    </>
  );
}
