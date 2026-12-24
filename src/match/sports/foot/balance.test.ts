import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { RawCatalog } from "../../../data/types";
import { balanceTable, ROWS, teamOfNote } from "./balance";
import { simulateQuick } from "./sim";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const N = 4000;
const rows = balanceTable(N, 1, cat);
const row = (label: string) => rows.find((r) => r.label === label)!;
const between = (value: number, low: number, high: number) => {
  expect(value).toBeGreaterThanOrEqual(low);
  expect(value).toBeLessThanOrEqual(high);
};

describe("équilibre", () => {
  it("équipes égales : des buts, des nuls et des tirs plausibles", () => {
    const r = row(ROWS.even);
    expect(r.matches).toBe(N);
    between(r.goals, 2.4, 3.0);
    between(r.drawRate, 0.2, 0.32);
    between(r.shots, 10, 15);
  });
  it("+5 de note : environ 62 % de victoires", () => between(row(ROWS.plus5).winRate, 0.57, 0.67));
  it("+10 de note : environ 75 % de victoires", () => between(row(ROWS.plus10).winRate, 0.7, 0.8));
  it("collectif 100 contre 0", () => between(row(ROWS.chemistry).winRate, 0.45, 0.55));
  it("3 joueurs complètement hors poste : au moins 5 points de moins", () => {
    expect(row(ROWS.even).winRate - row(ROWS.misplaced).winRate).toBeGreaterThanOrEqual(0.05);
  });
  it.each([ROWS.pressing, ROWS.balanced, ROWS.counter])("la bonne tactique : %s", (label) => between(row(label).winRate, 0.42, 0.48));

  it("le hasard n'efface pas la qualité : le meilleur gardien encaisse moins, les attaquants marquent", () => {
    const taken = new Set<string>();
    const home = teamOfNote(cat, 75, makeRng(11), "Nord", taken);
    const away = teamOfNote(cat, 75, makeRng(12), "Sud", taken);
    const keeper = (note: number) => cat.byPos.get("G")!.find((c) => c.note === note && !taken.has(c.id))!;
    home.xi[0] = keeper(81);
    away.xi[0] = keeper(69);
    const conceded = [0, 0];
    const scorers = { att: 0, mid: 0, def: 0 };
    for (let seed = 0; seed < N; seed++) {
      const result = simulateQuick({ seed, home, away, userSide: null, tactics: ["equilibre", "equilibre"] });
      conceded[0]! += result.score[1];
      conceded[1]! += result.score[0];
      for (const e of result.events) {
        if (e.t !== "goal" || e.kind === "csc") continue;
        const pos = cat.byId.get(e.scorer)!.pos;
        if (["AD", "AG", "BU"].includes(pos)) scorers.att++;
        else if (["MDC", "MC", "MOC"].includes(pos)) scorers.mid++;
        else scorers.def++;
      }
    }
    expect(conceded[0]!).toBeLessThan(conceded[1]! * 0.9);
    expect(scorers.att).toBeGreaterThan((scorers.att + scorers.mid + scorers.def) / 2);
    expect(scorers.mid).toBeGreaterThan(scorers.def);
  });
});
