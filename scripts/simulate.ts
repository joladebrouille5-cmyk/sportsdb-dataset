/**
 * Balance of the football match engine: computer against computer, with the real cards.
 *
 *   npm run simulate -- [matches per case=4000] [seed=1]
 */
import { readFileSync } from "node:fs";
import { indexCatalog } from "../src/data/catalog";
import type { RawCatalog } from "../src/data/types";
import { balanceTable } from "../src/match/sports/foot/balance";

const [matches = 4000, seed = 1] = process.argv.slice(2).map(Number);
const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const percent = (v: number) => `${(100 * v).toFixed(1)} %`;
const number = (v: number) => v.toFixed(2).replace(".", ",");

const started = performance.now();
const rows = balanceTable(matches, seed, cat);
console.log(`${matches} matchs par cas, graine ${seed}\n`);
console.log("| cas | victoires | nuls | buts par match | tirs par équipe |");
console.log("|---|---:|---:|---:|---:|");
for (const r of rows) {
  console.log(`| ${r.label} | ${percent(r.winRate).replace(".", ",")} | ${percent(r.drawRate).replace(".", ",")} | ${number(r.goals)} | ${number(r.shots)} |`);
}
console.log(`\n${number((performance.now() - started) / (matches * rows.length))} ms par match`);
