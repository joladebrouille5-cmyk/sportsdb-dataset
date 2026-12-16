import { TEAM_BUDGET, TEAM_SIZE } from "./constants";
import type { Card, Catalog, Save } from "./types";
import { statSum } from "./cards";

export function teamCost(ids: number[], cat: Catalog) {
  return ids.reduce((a, id) => a + (cat.byId.get(id)?.cost ?? 0), 0);
}

export function validateTeam(ids: number[], save: Save, cat: Catalog): { ok: boolean; reason?: string } {
  if (ids.length !== TEAM_SIZE) return { ok: false, reason: `Il faut exactement ${TEAM_SIZE} cartes.` };
  if (new Set(ids).size !== ids.length) return { ok: false, reason: "Une carte ne peut être choisie qu'une fois." };
  if (ids.some((id) => !cat.byId.has(id) || !save.owned[id])) return { ok: false, reason: "Carte non possédée." };
  const cost = teamCost(ids, cat);
  if (cost > TEAM_BUDGET) return { ok: false, reason: `Énergie ${cost}/${TEAM_BUDGET} : trop chère.` };
  return { ok: true };
}

/** Strongest valid team found among the owned cards (best total stats within the budget), or null. */
export function autoTeam(save: Save, cat: Catalog, tries = 600): number[] | null {
  const owned = Object.keys(save.owned).map(Number).map((id) => cat.byId.get(id)!).filter(Boolean);
  owned.sort((a, b) => a.cost - b.cost);
  const cheapest = owned.slice(0, TEAM_SIZE);
  if (cheapest.length < TEAM_SIZE || cheapest.reduce((a, c) => a + c.cost, 0) > TEAM_BUDGET) return null;
  const value = (t: Card[]) => t.reduce((a, c) => a + statSum(c), 0);
  let best = cheapest, bestVal = value(cheapest);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < tries; i++) {
    const team: Card[] = [];
    let budget = TEAM_BUDGET;
    const pool = [...owned].sort(() => rnd() - 0.5);
    for (const c of pool) {
      if (c.cost + (TEAM_SIZE - team.length - 1) <= budget) {
        team.push(c);
        budget -= c.cost;
        if (team.length === TEAM_SIZE) break;
      }
    }
    if (team.length === TEAM_SIZE && value(team) > bestVal) [best, bestVal] = [team, value(team)];
  }
  return best.map((c) => c.id);
}
