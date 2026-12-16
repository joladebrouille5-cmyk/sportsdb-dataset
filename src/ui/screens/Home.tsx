import { useEffect, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon } from "../icons";
import { todayLocal } from "../../game/economy";
import { validateDeck } from "../../game/deck";
import { TERRAINS } from "../../game/terrains";
import { SPORT_NAMES } from "../../game/constants";
import { Ticker } from "../motion";

function untilMidnight() {
  const n = new Date();
  const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
  const s = Math.floor((m.getTime() - n.getTime()) / 1000);
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}min`;
}

export function Home() {
  const { save, cat, go } = useApp();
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
  // terrain of the day: a tip that changes daily
  const day = Math.floor(Date.now() / 86_400_000);
  const tip = TERRAINS[day % TERRAINS.length];
  const news = [
    best ? `Ta star : ${best.name} (${best.note})` : "",
    n ? `${n} pack${n > 1 ? "s" : ""} à ouvrir` : `Prochain pack gratuit dans ${untilMidnight()}`,
    `Collection : ${owned} / ${cat.cards.length} cartes`,
    `Bilan : ${save.wins} victoire${save.wins > 1 ? "s" : ""}, ${save.losses} défaite${save.losses > 1 ? "s" : ""}`,
    `Terrain du jour : ${tip.name}${tip.sport ? ` (${SPORT_NAMES[tip.sport]})` : ""} — ${tip.short}`,
    deckOk ? "Deck prêt : à toi de jouer" : "Compose ton deck de 12 cartes",
  ].filter(Boolean);
  return (
    <>
      <TopBar back={false} />
      <main className="home">
        <section className="hero">
          <div className="spot" />
          {best && <Card card={best} size="m" tilt showcase />}
          <div className={`daily ${ready ? "ready" : ""}`}>
            <Icon name="pack" />
            {ready ? <span>Pack gratuit du jour disponible !</span> : <span>Prochain pack gratuit dans {untilMidnight()}</span>}
          </div>
        </section>
        <nav className="menu">
          <button className={`big ${n ? "glow" : ""}`} disabled={!n} onClick={() => go("open")}>
            <Icon name="pack" /> Ouvrir mes packs {n > 0 && <span className="badge">{n}</span>}
          </button>
          <button className="big primary" onClick={() => go("duel")}>
            <Icon name="play" /> Jouer un match
          </button>
          {!deckOk && <p className="hint">Compose d'abord un deck de 12 cartes.</p>}
          <div className="row">
            <button onClick={() => go("deck")}>
              <Icon name="deck" />
              Deck
            </button>
            <button onClick={() => go("shop")}>
              <Icon name="shop" />
              Boutique
            </button>
            <button onClick={() => go("collection")}>
              <Icon name="cards" />
              Collection
            </button>
          </div>
          <Ticker items={news} />
          <p className="stats-line">
            <span>
              <Icon name="trophy" className="icon" /> Victoires <b>{save.wins}</b>
            </span>
            <span>
              Défaites <b>{save.losses}</b>
            </span>
          </p>
        </nav>
      </main>
    </>
  );
}
