import { useEffect, useRef, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon } from "../icons";
import { packDesc, plural } from "../labels";
import { Sparks } from "../Sparks";
import { PackArt } from "./PackArt";
import { Walkout } from "./Walkout";
import { asButton, useDismiss } from "../a11y";

import { openPack } from "../../game/packs";
import { addCards, type AddResult } from "../../game/economy";
import { RARITY_NAMES } from "../../game/constants";
import type { Card as CardT } from "../../game/types";

export function PackOpening() {
  const { save, setSave, cat, rng, go } = useApp();
  const [opened, setOpened] = useState<{ cards: CardT[]; results: AddResult[] } | null>(null);
  const [flipped, setFlipped] = useState<boolean[]>([]);
  const [tearing, setTearing] = useState(false);
  const [walkout, setWalkout] = useState<CardT | null>(null);
  const [zoom, setZoom] = useState<CardT | null>(null);
  const next = save.unopened[0];
  // leaving during the tear cancels it: the pack stays in the pile instead of opening behind the player's back
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useDismiss(zoom ? () => setZoom(null) : null);

  const tear = () => {
    if (!next || tearing) return;
    setTearing(true);
    navigator.vibrate?.(30);
    timer.current = window.setTimeout(() => {
      const r = openPack(next.kind, save, cat, rng, next.sport);
      const a = addCards({ ...r.save, unopened: save.unopened.slice(1) }, r.cards.map((c) => c.id), cat);
      setSave(a.save); // persisted immediately: reloading cannot re-roll a pack
      // reveal order: lowest rarity first, biggest last
      const order = r.cards.map((_, i) => i).sort((i, j) => r.cards[i].rarity - r.cards[j].rarity);
      const cards = order.map((i) => r.cards[i]);
      setOpened({ cards, results: order.map((i) => a.results[i]) });
      setFlipped(cards.map(() => false));
      setTearing(false);
      const top = cards[cards.length - 1];
      if (top.rarity >= 3) setWalkout(top);
    }, 1100);
  };

  const flip = (i: number) => {
    if (opened && opened.cards[i].rarity >= 2) navigator.vibrate?.(opened.cards[i].rarity * 25);
    setFlipped((f) => f.map((x, j) => (j === i ? true : x)));
  };
  const allFlipped = flipped.length > 0 && flipped.every(Boolean);

  if (!opened)
    return (
      <>
        <TopBar title="Ouverture" />
        <main className="opening">
          {next ? (
            <>
              <PackArt kind={next.kind} sport={next.sport} torn={tearing} onClick={tear} />
              {!tearing && <div className="tap">Touche pour déchirer</div>}
              <p className="pack-plate">{packDesc(next.kind, next.sport)}</p>
              <p className="hint">{plural(save.unopened.length, "pack en attente", "packs en attente")}</p>
            </>
          ) : (
            <>
              <p className="hint">Plus de pack à ouvrir.</p>
              <button className="primary" onClick={() => go("shop")}>
                <Icon name="shop" /> Boutique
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
              className={`flip ${flipped[i] ? "flipped" : ""} glow-r${c.rarity}`}
              {...asButton(() => (flipped[i] ? setZoom(c) : flip(i)), flipped[i] ? `${c.name}, voir en grand` : `Retourner la carte ${i + 1} sur ${opened.cards.length}`)}
              style={{ animationDelay: `${i * 0.12}s` }}
            >
              <div className="inner">
                <div className="face back">
                  <Card card={c} faceDown size="s" />
                </div>
                <div className="face front">
                  <Card card={c} size="s" />
                  {flipped[i] && (
                    <span className={`tag ${opened.results[i].isNew ? "new" : "dup"}`}>
                      {opened.results[i].isNew ? (
                        "Nouvelle"
                      ) : (
                        <>
                          +{opened.results[i].dust} <Icon name="dust" />
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
              {flipped[i] && c.rarity >= 2 && <Sparks kind={c.rarity === 4 ? "burst-mythic" : c.rarity === 3 ? "burst-epic" : "burst-rare"} className="burst" />}
            </div>
          ))}
        </div>
        {!allFlipped ? (
          <button onClick={() => setFlipped(flipped.map(() => true))}>Tout retourner</button>
        ) : (
          <div className="summary panel">
            <dl className="sum-stats">
              <div>
                <dt>{newCount > 1 ? "Nouvelles" : "Nouvelle"}</dt>
                <dd>{newCount}</dd>
              </div>
              {dust > 0 && (
                <div>
                  <dt>Poussière</dt>
                  <dd>+{dust}</dd>
                </div>
              )}
              <div>
                <dt>Meilleure</dt>
                <dd className={`rc${opened.cards[opened.cards.length - 1].rarity}`}>{RARITY_NAMES[opened.cards[opened.cards.length - 1].rarity]}</dd>
              </div>
            </dl>
            <div className="sum-actions">
              {save.unopened.length > 0 && (
                <button className="primary glow" onClick={() => setOpened(null)}>
                  Pack suivant ({save.unopened.length})
                </button>
              )}
              <button onClick={() => go("collection")}>Collection</button>
              <button onClick={() => go("home")}>Accueil</button>
            </div>
          </div>
        )}
        {zoom && (
          <div className="modal" role="dialog" aria-modal="true" aria-label={`${zoom.name}, en grand`} onClick={() => setZoom(null)}>
            <Card card={zoom} size="l" tilt showcase />
          </div>
        )}
        {walkout && (
          <Walkout
            card={walkout}
            onDone={() => {
              setWalkout(null);
              setFlipped((f) => f.map((x, i) => (i === f.length - 1 ? true : x)));
            }}
          />
        )}
      </main>
    </>
  );
}
