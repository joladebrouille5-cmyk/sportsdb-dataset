/**
 * Balance simulation (outside the app): AI vs AI matches with the real rules (src/game) and cards-v2.json.
 *
 *   npm run simulate -- [matches=1000] [level=1] [seed=7] [offset=0] [cards.json]
 *
 * The app's rule: a card's base power is its stat on the terrain's axis (VIT/TEC/PUI), its note on "★" terrains.
 * offset K (what-if, nothing changes in the app) lowers notes and stats by K.
 * Modelled by lowering notes, stats and the terrains' stat thresholds by K in memory.
 *
 * Decks: 12 random distinct cards following a realistic cost curve (mean cost drawn in 2.2-3.8, then
 * 12 costs around it), each deck with its own rarity profile, so average rarity and cost both vary.
 * Both sides use the same AI level (1 = greedy, the "Normal" opponent; 2 = Difficile, much slower).
 */
import { readFileSync } from "node:fs";
import { makeCatalog } from "../src/game/cards";
import { capacityOf, endTurn, MIN_POWER, newMatch, standing, TURNS, winner, type Match, type Side } from "../src/game/match";
import { aiPlays } from "../src/game/matchAi";
import { makeRng, shuffle, type Rng } from "../src/game/rng";
import type { Card, Level } from "../src/game/types";
import { TERRAINS } from "../src/game/terrains";

const N = Number(process.argv[2] ?? 1000);
const LEVEL = Number(process.argv[3] ?? 1) as Level;
const SEED = Number(process.argv[4] ?? 7);
const OFFSET = Number(process.argv[5] ?? 0);
/** Optional what-if card file (same schema as cards-v2.json), e.g. with adjusted notes/costs. */
const CARDS = process.argv[6];
const RARITY = ["Commun", "Peu commun", "Rare", "Épique", "Mythique"];

const cards: Card[] = JSON.parse(readFileSync(CARDS ?? new URL("../cards-v2.json", import.meta.url), "utf8"));
const realNote = new Map(cards.map((c) => [c.id, c.note]));
if (OFFSET) {
  for (const c of cards) {
    c.note -= OFFSET;
    for (const k of ["VIT", "TEC", "PUI"] as const) c.stats[k] -= OFFSET;
  }
  for (const t of TERRAINS)
    for (const f of t.fx) {
      if (f.k === "stat") { if (f.min != null) f.min -= OFFSET; if (f.max != null) f.max -= OFFSET; }
      if (f.k === "eachTurn" && f.except) f.except = [f.except[0], f.except[1] - OFFSET];
    }
}
// what-if places: SLOTS="2,octogone=1,panier=3" sets every terrain to 2 places, with overrides
if (process.env.SLOTS) {
  const [def, ...over] = process.env.SLOTS.split(",");
  const o = new Map(over.map((x) => x.split("=") as [string, string]));
  for (const t of TERRAINS) t.slots = Number(o.get(t.id) ?? def);
}
const cat = makeCatalog(cards);
const rng = makeRng(SEED);

// ---------- deck generation ----------
const byCost = new Map<number, Card[]>();
for (const c of cat.cards) byCost.set(c.cost, [...(byCost.get(c.cost) ?? []), c]);

function gauss(r: Rng) {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}
function randomDeck(r: Rng): number[] {
  const mean = 2.2 + r() * 1.6;
  // rarity profile: how much this deck favours each rarity (a collection, from starter to whale)
  const tilt = r() * 3.2; // 0 = mostly Communes … 3.2 = mostly Épiques/Mythiques
  const w = [0, 1, 2, 3, 4].map((k) => Math.exp(-((k - tilt) ** 2) / 1.6));
  const deck: Card[] = [];
  let guard = 0;
  while (deck.length < 12 && guard++ < 5000) {
    const cost = Math.max(1, Math.min(6, Math.round(mean + gauss(r) * 1.15)));
    const pool = (byCost.get(cost) ?? []).filter((c) => !deck.includes(c));
    if (!pool.length) continue;
    const tot = pool.reduce((a, c) => a + w[c.rarity], 0);
    let x = r() * tot;
    const c = pool.find((p) => (x -= w[p.rarity]) <= 0) ?? pool[pool.length - 1];
    deck.push(c);
  }
  return deck.map((c) => c.id);
}

// ---------- one match, with play tracking ----------
interface Track { drawn6: number; played6: number }
function play(d0: number[], d1: number[], r: Rng, tr: Track): { w: Side | -1; m: Match; played: Set<number>[] } {
  let m = newMatch(d0, d1, r);
  const played = [new Set<number>(), new Set<number>()];
  while (!m.over) {
    const p0 = aiPlays(m, cat, 0, LEVEL, r), p1 = aiPlays(m, cat, 1, LEVEL, r);
    if (m.turn === TURNS)
      for (const s of [0, 1] as const) {
        const six = m.hand[s].filter((h) => cat.byId.get(h.id)!.cost === 6);
        tr.drawn6 += six.length;
        tr.played6 += six.filter((h) => [p0, p1][s].some((p) => p.id === h.id)).length;
      }
    p0.forEach((p) => played[0].add(p.id));
    p1.forEach((p) => played[1].add(p.id));
    m = endTurn(m, cat, [p0, p1], r);
  }
  return { w: winner(m, cat), m, played };
}

// ---------- run ----------
const avg = (ids: number[], f: (c: Card) => number) => ids.reduce((a, id) => a + f(cat.byId.get(id)!), 0) / ids.length;
type Row = { rar: number; cost: number; score: number; oppRar: number; has6: boolean };
const rows: Row[] = [];
const inWin = new Map<number, number>(), inDeck = new Map<number, number>(), winWith = new Map<number, number>();
const playedCount = new Map<number, number>();
const tr: Track = { drawn6: 0, played6: 0 };
let laneSum = 0, laneN = 0, placed = 0, cap = 0;
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const d = [randomDeck(rng), randomDeck(rng)];
  const { w, m, played } = play(d[0], d[1], rng, tr);
  standing(m, cat).lanes.forEach(([a, b]) => ((laneSum += a + b), (laneN += 2)));
  placed += m.lanes.reduce((a, l) => a + l.units.length, 0) / 2;
  cap += capacityOf(m);
  for (const s of [0, 1] as const) {
    const score = w === -1 ? 0.5 : w === s ? 1 : 0;
    rows.push({ rar: avg(d[s], (c) => c.rarity), cost: avg(d[s], (c) => c.cost), score, oppRar: avg(d[1 - s], (c) => c.rarity), has6: d[s].some((id) => cat.byId.get(id)!.cost === 6) });
    for (const id of d[s]) {
      inDeck.set(id, (inDeck.get(id) ?? 0) + 1);
      winWith.set(id, (winWith.get(id) ?? 0) + score);
      if (score === 1) inWin.set(id, (inWin.get(id) ?? 0) + 1);
    }
    played[s].forEach((id) => playedCount.set(id, (playedCount.get(id) ?? 0) + 1));
  }
  if ((i + 1) % 100 === 0) process.stderr.write(`\r${i + 1}/${N} matchs`);
}
process.stderr.write("\n");

// ---------- report ----------
const pct = (x: number) => `${(100 * x).toFixed(1)} %`;
function table(title: string, key: (r: Row) => number, edges: number[], label: (a: number, b: number) => string) {
  console.log(`\n## ${title}\n\n| tranche | decks | victoires |\n|---|---:|---:|`);
  for (let i = 0; i < edges.length - 1; i++) {
    const g = rows.filter((r) => key(r) >= edges[i] && key(r) < edges[i + 1]);
    if (g.length) console.log(`| ${label(edges[i], edges[i + 1])} | ${g.length} | ${pct(g.reduce((a, r) => a + r.score, 0) / g.length)} |`);
  }
}
console.log(`# Simulation d'équilibrage — ${N} matchs IA (niveau ${LEVEL}) contre IA, graine ${SEED}${OFFSET ? ` — HYPOTHÈSE puissance de base = note − ${OFFSET}` : " — base = stat du terrain (VIT/TEC/PUI), note sur ★"}`);
console.log(`\nDurée ${((Date.now() - t0) / 1000).toFixed(0)} s · puissance moyenne d'un camp sur un terrain en fin de match : ${(laneSum / laneN).toFixed(0)} · cartes posées par camp : ${(placed / N).toFixed(1)} sur ${(cap / N).toFixed(1)} places`);
const draws = rows.filter((r) => r.score === 0.5).length / 2;
console.log(`Matchs nuls : ${draws} (${pct(draws / N)})`);
table("Victoires selon la rareté moyenne du deck (0 = Commun … 4 = Mythique)", (r) => r.rar, [0, 0.5, 1, 1.5, 2, 2.5, 3, 5], (a, b) => (b === 5 ? `≥ ${a}` : `${a} – ${b}`));
table("Victoires selon l'écart de rareté moyenne avec l'adversaire", (r) => r.rar - r.oppRar, [-5, -1.5, -1, -0.5, -0.15, 0.15, 0.5, 1, 1.5, 5], (a, b) => (a === -5 ? `< ${b}` : b === 5 ? `> +${a}` : `${a > 0 ? "+" : ""}${a} – ${b > 0 ? "+" : ""}${b}`));
table("Victoires selon le coût moyen du deck", (r) => r.cost, [0, 2, 2.5, 3, 3.5, 4, 9], (a, b) => (a === 0 ? `< ${b}` : b === 9 ? `≥ ${a}` : `${a} – ${b}`));

console.log(`\n## Par rareté des cartes : présence, taux de jeu, victoires quand la carte est dans le deck\n\n| rareté | decks contenant | jouée (si dans le deck) | victoires du deck |\n|---|---:|---:|---:|`);
for (let r = 0; r < 5; r++) {
  const ids = [...inDeck.keys()].filter((id) => cat.byId.get(id)!.rarity === r);
  const n = ids.reduce((a, id) => a + inDeck.get(id)!, 0);
  const pl = ids.reduce((a, id) => a + (playedCount.get(id) ?? 0), 0);
  const ww = ids.reduce((a, id) => a + (winWith.get(id) ?? 0), 0);
  console.log(`| ${RARITY[r]} | ${n} | ${pct(pl / n)} | ${pct(ww / n)} |`);
}
console.log(`\n## Par coût\n\n| coût | cartes | decks contenant | jouée (si dans le deck) | victoires du deck | note moy. | puissance de base / ⚡ |\n|---:|---:|---:|---:|---:|---:|---:|`);
for (let k = 1; k <= 6; k++) {
  const ids = [...inDeck.keys()].filter((id) => cat.byId.get(id)!.cost === k);
  const n = ids.reduce((a, id) => a + inDeck.get(id)!, 0);
  const pl = ids.reduce((a, id) => a + (playedCount.get(id) ?? 0), 0);
  const ww = ids.reduce((a, id) => a + (winWith.get(id) ?? 0), 0);
  const all = byCost.get(k) ?? [];
  const note = all.reduce((a, c) => a + realNote.get(c.id)!, 0) / all.length;
  const base = all.reduce((a, c) => a + Math.max(MIN_POWER, realNote.get(c.id)! - OFFSET), 0) / all.length;
  console.log(`| ${k} | ${all.length} | ${n} | ${pct(pl / n)} | ${pct(ww / n)} | ${note.toFixed(1)} | ${(base / k).toFixed(1)} |`);
}
console.log(`\nCartes coût 6 en main au tour 6 : ${tr.drawn6}, posées : ${tr.played6} (${pct(tr.played6 / Math.max(1, tr.drawn6))}).`);
const w6 = rows.filter((r) => r.has6), wo6 = rows.filter((r) => !r.has6);
console.log(`Decks avec ≥ 1 carte coût 6 : ${pct(w6.reduce((a, r) => a + r.score, 0) / w6.length)} de victoires (${w6.length}) · sans : ${pct(wo6.reduce((a, r) => a + r.score, 0) / wo6.length)} (${wo6.length}).`);

console.log(`\n## Les 10 cartes les plus présentes dans les decks gagnants\n\n| carte | rareté | coût | note | capacité | dans un deck gagnant | victoires quand dans le deck |\n|---|---|---:|---:|---|---:|---:|`);
[...inWin.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([id, n]) => {
  const c = cat.byId.get(id)!;
  console.log(`| ${c.name} | ${RARITY[c.rarity]} | ${c.cost} | ${realNote.get(c.id)} | ${c.ability?.name ?? "—"} | ${n} | ${pct(winWith.get(id)! / inDeck.get(id)!)} (${inDeck.get(id)}) |`);
});
