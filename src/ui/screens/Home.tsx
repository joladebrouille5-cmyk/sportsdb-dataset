import { useEffect, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { Icon } from "../icons";
import { todayLocal } from "../../game/economy";
import { validateTeam } from "../../game/team";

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
  const teamOk = validateTeam(save.team, save, cat).ok;
  const best = Object.keys(save.owned)
    .map((id) => cat.byId.get(+id)!)
    .sort((a, b) => b.rarity - a.rarity || b.cost - a.cost || b.stats[0] + b.stats[2] - a.stats[0] - a.stats[2])[0];
  const n = save.unopened.length;
  const ready = save.lastDaily !== todayLocal();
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
            <Icon name="play" /> Jouer un duel
          </button>
          {!teamOk && <p className="hint">Compose d'abord une équipe valide de 5 cartes (≤ 15 énergie).</p>}
          <div className="row">
            <button onClick={() => go("team")}>
              <Icon name="deck" />
              Équipe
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
