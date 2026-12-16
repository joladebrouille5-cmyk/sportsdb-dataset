import { useMemo, useState } from "react";
import { Icon } from "../icons";
import { useApp } from "../store";
import { TopBar } from "../TopBar";
import { Card } from "../Card";
import { autoTeam, teamCost, validateTeam } from "../../game/team";
import { SPORT_NAMES, TEAM_BUDGET, TEAM_SIZE } from "../../game/constants";
import type { Sport } from "../../game/types";

export function TeamBuilder() {
  const { save, setSave, cat, go } = useApp();
  const [team, setTeam] = useState<number[]>(save.team.filter((id) => save.owned[id]));
  const [sport, setSport] = useState<Sport | "all">("all");
  const cost = teamCost(team, cat);
  const v = validateTeam(team, save, cat);
  const owned = useMemo(
    () =>
      Object.keys(save.owned)
        .map((id) => cat.byId.get(+id)!)
        .filter((c) => c && (sport === "all" || c.sport === sport))
        .sort((a, b) => b.rarity - a.rarity || b.cost - a.cost || a.name.localeCompare(b.name)),
    [save.owned, cat, sport],
  );
  const toggle = (id: number) => {
    if (team.includes(id)) return setTeam(team.filter((x) => x !== id));
    if (team.length >= TEAM_SIZE) return;
    setTeam([...team, id]);
  };
  return (
    <>
      <TopBar title="Équipe" />
      <main className="team">
        <div className="team-slots">
          {Array.from({ length: TEAM_SIZE }, (_, i) => {
            const c = cat.byId.get(team[i]);
            return c ? (
              <Card key={c.id} card={c} size="xs" onClick={() => toggle(c.id)} />
            ) : (
              <div key={i} className="slot" />
            );
          })}
        </div>
        <div className={`energy ${cost > TEAM_BUDGET ? "over" : ""}`}>
          <span>
            <Icon name="bolt" /> Énergie {cost} / {TEAM_BUDGET}
          </span>
          <span className="bar">
            <i style={{ width: `${Math.min(100, (100 * cost) / TEAM_BUDGET)}%` }} />
          </span>
        </div>
        <div className="row">
          <button
            className="primary"
            disabled={!v.ok}
            onClick={() => {
              setSave({ ...save, team });
              go("duel");
            }}
          >
            Enregistrer et jouer
          </button>
          <button disabled={!v.ok} onClick={() => setSave({ ...save, team })}>
            Enregistrer
          </button>
          <button onClick={() => setTeam(autoTeam(save, cat) ?? team)}>✨ Équipe auto</button>
        </div>
        {!v.ok && <p className="hint">{v.reason}</p>}
        <div className="chips">
          {(["all", "foot", "basket", "mma", "catch"] as const).map((s) => (
            <button key={s} className={`chip ${sport === s ? "on" : ""}`} onClick={() => setSport(s)}>
              {s === "all" ? "Tous" : SPORT_NAMES[s]}
            </button>
          ))}
        </div>
        <p className="hint">Touche une carte pour l'ajouter ou la retirer. Une équipe = 5 cartes, coût total ≤ 15.</p>
        <div className="grid">
          {owned.map((c) => (
            <div key={c.id} className={`pickable ${team.includes(c.id) ? "picked" : ""}`}>
              <Card card={c} size="s" onClick={() => toggle(c.id)} />
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
