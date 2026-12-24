/**
 * How fast a regular player progresses (spec 8): the free pack, 8 matches and the objectives each day, with the real
 * cards and the game's own rules.
 *
 *   npm run progression -- [players=200] [days=14] [seed=1]
 */
import { readFileSync } from "node:fs";
import { indexCatalog } from "../src/data/catalog";
import type { RawCatalog } from "../src/data/types";
import { MATCHES_A_DAY, simulateProgressionDetail } from "../src/economy/progression";

const [players = 200, days = 14, seed = 1] = process.argv.slice(2).map(Number);
const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const percent = (v: number) => `${(100 * v).toFixed(0)} %`;
const number = (v: number) => v.toFixed(1).replace(".", ",");

const started = performance.now();
const full = simulateProgressionDetail(players, days, seed, cat);
const without = simulateProgressionDetail(players, days, seed, cat, { objectives: false });

console.log(`${players} joueurs, ${days} jours, ${MATCHES_A_DAY} matchs par jour, graine ${seed}`);
console.log("Cibles : un premier Élite pour 80 % au jour 7, un onze Or pour 80 % au jour 14.\n");
console.log("| jour | premier Élite | onze Or | sans objectifs : Élite | sans objectifs : onze Or | division | cartes |");
console.log("|---:|---:|---:|---:|---:|---:|---:|");
for (let d = 1; d <= days; d++) {
  console.log(`| ${d} | ${percent(full.firstEliteByDay[d]!)} | ${percent(full.allGoldByDay[d]!)} | ${percent(without.firstEliteByDay[d]!)} | ${percent(without.allGoldByDay[d]!)} | ${full.division[d]} | ${full.cards[d]} |`);
}
console.log(
  `\nPar joueur : ${number(full.matches)} matchs (${percent(full.winRate)} gagnés), ${number(full.classiques)} Classiques ` +
  `(${number(without.classiques)} sans objectifs), ${number(full.dailyDone)} objectifs du jour sur ${3 * days}, ` +
  `${number(full.weeklyDone)} de la semaine.`,
);
console.log(`\nCalculé en ${number((performance.now() - started) / 1000)} s.`);
