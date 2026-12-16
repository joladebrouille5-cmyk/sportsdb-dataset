import { useEffect, useState } from "react";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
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
    .sort((a, b) => b.rarity - a.rarity || b.cost - a.cost)
    .slice(0, 3);
  const n = save.unopened.length;
  return (
    <>
      <TopBar back={false} />
      <main className="home">
        <section className="hero">
          <div className="hero-cards">
            {best.map((c, i) => (
              <Card key={c.id} card={c} size="s" className={`fan fan-${i}`} />
            ))}
          </div>
          <div className="daily">
            {save.lastDaily === todayLocal() ? (
              <span>Prochain pack gratuit dans {untilMidnight()}</span>
            ) : (
              <span>Pack gratuit du jour disponible !</span>
            )}
          </div>
        </section>
        <nav className="menu">
          <button className={`big ${n ? "glow" : ""}`} disabled={!n} onClick={() => go("open")}>
            🎁 Ouvrir mes packs {n > 0 && <span className="badge">{n}</span>}
          </button>
          <button className="big primary" onClick={() => go("duel")}>
            ⚔️ Jouer un duel
          </button>
          {!teamOk && <p className="hint">Compose d'abord une équipe valide de 5 cartes (≤ 15 énergie).</p>}
          <div className="row">
            <button onClick={() => go("team")}>🛡️ Équipe</button>
            <button onClick={() => go("shop")}>🛒 Boutique</button>
            <button onClick={() => go("collection")}>📚 Collection</button>
          </div>
          <p className="stats-line">
            Victoires {save.wins} · Défaites {save.losses}
          </p>
        </nav>
      </main>
    </>
  );
}
