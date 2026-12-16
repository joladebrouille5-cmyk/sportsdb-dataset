import type { Catalog, Sport, StatKey } from "./types";
import { lanePower, specialty, terrainOf, unitPower, type Match, type Side } from "./match";

/**
 * One "temps fort" per terrain where cards were put down this turn: the strongest new card attacks in the style of its
 * best stat (VIT / TEC / PUI), in the sport of the venue, and the result says who leads the terrain now.
 * Pure: the match screen only animates it.
 */
export interface Highlight {
  li: number;
  side: Side;
  /** The card that makes the play, and the opponent's best card on the terrain (if any). */
  uid: number;
  target?: number;
  kind: Sport;
  stat: StatKey;
  /** "Mbappé", "frappe", "BUT !" */
  name: string;
  move: string;
  result: string;
  outcome: "hit" | "miss" | "tie";
}

const MOVES: Record<Sport, Record<StatKey, string>> = {
  foot: { VIT: "accélère", TEC: "dribble", PUI: "frappe" },
  basket: { VIT: "fonce", TEC: "shoote", PUI: "dunke" },
  mma: { VIT: "enchaîne", TEC: "étrangle", PUI: "cogne" },
  catch: { VIT: "plonge", TEC: "verrouille", PUI: "soulève" },
};
const HIT: Record<Sport, Record<StatKey, string>> = {
  foot: { VIT: "BUT !", TEC: "BUT !", PUI: "BUT !" },
  basket: { VIT: "PANIER !", TEC: "3 PTS !", PUI: "DUNK !" },
  mma: { VIT: "TKO !", TEC: "SOUMIS !", PUI: "KO !" },
  catch: { VIT: "1, 2, 3 !", TEC: "ABANDON !", PUI: "1, 2, 3 !" },
};
const MISS: Record<Sport, string> = { foot: "ARRÊT !", basket: "CONTRÉ !", mma: "ESQUIVÉ !", catch: "CONTRÉ !" };
export const TIE_WORD = "ÉGALITÉ";

const SUFFIX = /^(j[úu]nior|jr\.?|sr\.?|ii|iii|iv|filho|neto)$/i;

/** "Kylian Mbappé" → "Mbappé", "Vinícius Júnior" → "Vinícius", "Rodri" → "Rodri". */
export function shortName(name: string): string {
  const t = name.trim().split(/\s+/);
  if (t.length === 1) return t[0];
  const last = t[t.length - 1];
  return SUFFIX.test(last) ? t[t.length - 2] : last;
}

/** Best card of a side at the end of the match (highest power on the board), for "MVP du match". */
export function mvp(m: Match, cat: Catalog, side: Side): { id: number; li: number; power: number } | null {
  let best: { id: number; li: number; power: number } | null = null;
  m.lanes.forEach((lane, li) => {
    for (const u of lane.units) {
      if (u.side !== side) continue;
      const power = unitPower(m, cat, li, u);
      if (!best || power > best.power) best = { id: u.id, li, power };
    }
  });
  return best;
}

/** Plays of the turn that just ended: `prev` is the match before endTurn, `next` after. At most one per terrain. */
export function highlights(prev: Match, next: Match, cat: Catalog): Highlight[] {
  const out: Highlight[] = [];
  next.lanes.forEach((lane, li) => {
    const fresh = lane.units.filter((u) => u.uid >= prev.uid);
    if (!fresh.length) return;
    const power = (uid: number) => unitPower(next, cat, li, lane.units.find((u) => u.uid === uid)!);
    const actor = fresh.reduce((a, u) => (power(u.uid) > power(a.uid) ? u : a));
    const side = actor.side;
    const foes = lane.units.filter((u) => u.side !== side);
    const target = foes.length ? foes.reduce((a, u) => (power(u.uid) > power(a.uid) ? u : a)).uid : undefined;
    const c = cat.byId.get(actor.id)!;
    const t = terrainOf(lane);
    const kind: Sport = lane.revealed && t.sport ? t.sport : c.sport;
    const stat = specialty(c);
    // a goalkeeper does not score: the clearance either keeps the lead (save) or not
    const keeper = kind === "foot" && /gardien/i.test(c.pos);
    const mine = lanePower(next, cat, li, side);
    const theirs = lanePower(next, cat, li, (1 - side) as Side);
    const outcome = mine > theirs ? "hit" : mine < theirs ? "miss" : "tie";
    out.push({
      li, side, uid: actor.uid, target, kind, stat,
      name: shortName(c.name),
      move: keeper ? "relance" : MOVES[kind][stat],
      result: outcome === "tie" ? TIE_WORD : keeper ? (outcome === "hit" ? "PARADE !" : "BATTU !") : outcome === "hit" ? HIT[kind][stat] : MISS[kind],
      outcome,
    });
  });
  return out;
}
