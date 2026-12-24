/**
 * How often the better team wins: the figures behind the test and `npm run simulate`. Teams are made of real cards around
 * a wanted rating, and every match is between computers.
 */
import { lineUpChemistry } from "../../../club/chemistry";
import { FORMATIONS } from "../../../club/formations";
import { autoBuild } from "../../../club/squad";
import { hashSeed, makeRng, type Rng } from "../../../core/rng";
import type { Card, Catalog, FootPos } from "../../../data/types";
import { simulateQuick } from "./sim";
import type { TacticId, TeamSheet } from "./types";

export interface BalanceRow { label: string; matches: number; winRate: number; drawRate: number; goals: number; shots: number }

export const ROWS = {
  even: "Équipes égales",
  plus5: "+5 de note (nuls exclus)",
  plus10: "+10 de note (nuls exclus)",
  chemistry: "Collectif 100 contre 0",
  misplaced: "3 joueurs hors poste",
  pressing: "Pressing haut contre équilibré",
  balanced: "Équilibré contre contre-attaque",
  counter: "Contre-attaque contre pressing haut",
} as const;

const BASE = 75;
const PAIRS = 12;
const FORMATION = "4-3-3";

/**
 * A team of the computer's kind, built by `autoBuild` from a handful of cards at its own positions, rated `note` or as
 * close as the catalogue has: one more card than the eleven needs at each position, for the bench. Cards in `taken` are
 * left out, and those picked are added to it. The collectif is set to 50, the same for everyone.
 */
export function teamOfNote(cat: Catalog, note: number, rng: Rng, name: string, taken = new Set<string>()): TeamSheet {
  const needed = new Map<FootPos, number>();
  for (const slot of FORMATIONS[FORMATION]) needed.set(slot.pos, (needed.get(slot.pos) ?? 0) + 1);
  const pool: Card[] = [];
  for (const [pos, count] of needed) {
    const free = rng.shuffle((cat.byPos.get(pos) ?? []).filter((c) => !taken.has(c.id)));
    // Nearest first; equally near, one above and one below in turn.
    free.sort((a, b) => Math.abs(a.note - note) - Math.abs(b.note - note));
    for (const card of free.slice(0, count + 1)) {
      pool.push(card);
      taken.add(card.id);
    }
  }
  const squad = autoBuild(pool, FORMATION, cat);
  const cards = (ids: (string | null)[]) => ids.flatMap((id) => (id === null ? [] : [cat.byId.get(id)!]));
  const xi = cards(squad.xi);
  const chem = { ...lineUpChemistry(FORMATION, xi), total: 50 };
  return { name, short: name.slice(0, 3).toUpperCase(), crest: null, squad, xi, bench: cards(squad.bench), chem, style: null };
}

/** Three players in each other's places, none of which suits them: a centre-back up front, a forward in midfield. */
function misplaced(team: TeamSheet): TeamSheet {
  const slots = FORMATIONS[team.squad.formation];
  const [back, middle, front] = ["DC", "MC", "BU"].map((pos) => slots.findIndex((s) => s.pos === pos)) as [number, number, number];
  const xi = [...team.xi];
  [xi[back], xi[front], xi[middle]] = [team.xi[middle]!, team.xi[back]!, team.xi[front]!];
  return { ...team, xi, squad: { ...team.squad, xi: xi.map((c) => c.id) } };
}

const withChemistry = (team: TeamSheet, total: number): TeamSheet => ({ ...team, chem: { ...team.chem, total } });

interface Case {
  label: string;
  /** Rating of the home side; the away side is always at the base. */
  note: number;
  home?: (t: TeamSheet) => TeamSheet;
  away?: (t: TeamSheet) => TeamSheet;
  tactics?: [TacticId, TacticId];
  decisive?: boolean;
}

const CASES: Case[] = [
  { label: ROWS.even, note: BASE },
  { label: ROWS.plus5, note: BASE + 5, decisive: true },
  { label: ROWS.plus10, note: BASE + 10, decisive: true },
  { label: ROWS.chemistry, note: BASE, home: (t) => withChemistry(t, 100), away: (t) => withChemistry(t, 0) },
  { label: ROWS.misplaced, note: BASE, home: misplaced },
  { label: ROWS.pressing, note: BASE, tactics: ["pressing", "equilibre"] },
  { label: ROWS.balanced, note: BASE, tactics: ["equilibre", "contre"] },
  { label: ROWS.counter, note: BASE, tactics: ["contre", "pressing"] },
];

/**
 * `n` matches for each case. `winRate` is the home side's (the one with the advantage), out of all matches, or out of the
 * decided ones for the two rating cases; `goals` is per match, `shots` per team and per match.
 */
export function balanceTable(n: number, seed: number, cat: Catalog): BalanceRow[] {
  return CASES.map(({ label, note, home, away, tactics = ["equilibre", "equilibre"], decisive }) => {
    // A dozen pairs of teams, so that no figure hangs on one draw of cards.
    const pairs = Array.from({ length: PAIRS }, (_, p) => {
      const rng = makeRng(hashSeed(seed, "equipes", p));
      const taken = new Set<string>();
      const first = teamOfNote(cat, note, rng.fork("domicile"), "Nord", taken);
      const second = teamOfNote(cat, BASE, rng.fork("exterieur"), "Sud", taken);
      return { home: home?.(first) ?? first, away: away?.(second) ?? second };
    });
    let wins = 0;
    let draws = 0;
    let goals = 0;
    let shots = 0;
    for (let i = 0; i < n; i++) {
      const result = simulateQuick({ seed: hashSeed(seed, "match", i), ...pairs[i % PAIRS]!, userSide: null, tactics });
      const [a, b] = result.score;
      wins += a > b ? 1 : 0;
      draws += a === b ? 1 : 0;
      goals += a + b;
      shots += result.stats.shots[0] + result.stats.shots[1];
    }
    return {
      label, matches: n, winRate: wins / (decisive ? n - draws : n), drawRate: draws / n, goals: goals / n, shots: shots / (2 * n),
    };
  });
}
