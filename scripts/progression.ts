/**
 * Progression simulation (outside the app): how a player's collection fares against each opponent as it grows.
 *
 *   npm run progression -- [matches per cell=200] [seed=7]
 *
 * A "player" starts like a new save (starter cards + 3 Standard packs), then opens more Standard packs; at each stage
 * their best deck (autoDeck, as the app builds it) plays the AI opponents of every level and the Career rounds.
 * The player is played by the greedy AI (the "Normal" opponent's brain): a fair stand-in for a casual human.
 */
import { readFileSync } from "node:fs";
import { makeCatalog } from "../src/game/cards";
import { endTurn, newMatch, winner } from "../src/game/match";
import { aiDeck, aiPlays } from "../src/game/matchAi";
import { autoDeck, ownedCards } from "../src/game/deck";
import { addCards, newSave } from "../src/game/economy";
import { openPack } from "../src/game/packs";
import { makeRng, type Rng } from "../src/game/rng";
import { CAREER, opponentDeck } from "../src/game/career";
import type { Card, Level, Save } from "../src/game/types";

const N = Number(process.argv[2] ?? 200);
const SEED = Number(process.argv[3] ?? 7);
const cards: Card[] = JSON.parse(readFileSync(new URL("../public/data/cards.json", import.meta.url), "utf8"));
const cat = makeCatalog(cards);
const STAGES = [0, 10, 30, 80];

function play(d0: number[], d1: number[], level: Level, r: Rng): number {
  let m = newMatch(d0, d1, r);
  while (!m.over) m = endTurn(m, cat, [aiPlays(m, cat, 0, 1, r), aiPlays(m, cat, 1, level, r)], r);
  const w = winner(m, cat);
  return w === 0 ? 1 : w === -1 ? 0.5 : 0;
}

function grow(save: Save, packs: number, r: Rng): Save {
  let s = save;
  for (let i = 0; i < packs; i++) {
    const o = openPack("standard", s, cat, r);
    s = addCards(o.save, o.cards.map((c) => c.id), cat).save;
  }
  return s;
}

const pct = (x: number) => `${Math.round(100 * x)} %`;
const rng = makeRng(SEED);
const cols = ["Facile", "Normal", "Difficile", ...CAREER.map((c) => c.short)];
console.log(`# Progression — ${N} matchs par case, graine ${SEED}\n`);
console.log(`| packs ouverts | rareté moy. du deck | ${cols.join(" | ")} |\n|---|---:|${cols.map(() => "---:").join("|")}|`);
for (const extra of STAGES) {
  const res: number[] = Array(cols.length).fill(0);
  let rar = 0;
  for (let i = 0; i < N; i++) {
    const r = makeRng(SEED * 1000 + i);
    const s = grow(grow(newSave(cat, r), 3, r), extra, r);
    const deck = autoDeck(ownedCards(s, cat));
    rar += deck.reduce((a, id) => a + cat.byId.get(id)!.rarity, 0) / deck.length;
    ([0, 1, 2] as Level[]).forEach((lv) => (res[lv] += play(deck, aiDeck(cat, lv, rng), lv, rng)));
    CAREER.forEach((t, k) => (res[3 + k] += play(deck, opponentDeck(cat, t.rounds[t.rounds.length - 1], rng), t.rounds[t.rounds.length - 1].level, rng)));
  }
  console.log(`| ${extra + 3} | ${(rar / N).toFixed(2)} | ${res.map((x) => pct(x / N)).join(" | ")} |`);
}

// Every round of the career, for a player at the start, then after 10 and 30 more packs.
console.log(`\n## Toutes les manches de la carrière\n\n| manche | ${[0, 10, 30].map((x) => `${x + 3} packs`).join(" | ")} |\n|---|---:|---:|---:|`);
const decks = [0, 10, 30].map((extra) =>
  Array.from({ length: N }, (_, i) => {
    const r = makeRng(SEED * 7000 + i);
    return autoDeck(ownedCards(grow(grow(newSave(cat, r), 3, r), extra, r), cat));
  }),
);
for (const tr of CAREER)
  for (const round of tr.rounds) {
    const row = decks.map((ds) => ds.reduce((a, d) => a + play(d, opponentDeck(cat, round, rng), round.level, rng), 0) / N);
    console.log(`| ${tr.short} · ${round.name} | ${row.map(pct).join(" | ")} |`);
  }
