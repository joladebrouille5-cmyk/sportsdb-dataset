import { makeCatalog } from "./cards";
import type { Card, Rarity, Sport } from "./types";

/** Synthetic catalogue for tests: shares per rarity like the real one. */
export function fixtureCatalog(): ReturnType<typeof makeCatalog> {
  const sports: Sport[] = ["foot", "basket", "mma", "catch"];
  const counts = [55, 25, 12, 6, 2];
  const cards: Card[] = [];
  let id = 1;
  for (const sport of sports)
    counts.forEach((n, r) => {
      for (let i = 0; i < n; i++) {
        const base = 40 + r * 10 + (i % 7);
        cards.push({
          id: id++, pid: `p${id}`, name: `${sport}-${r}-${i}`, sport, pos: "X", team: "T",
          rarity: r as Rarity, cost: r === 4 ? 5 : r === 3 ? 4 : 1 + (i % 3), stats: [base, base + 1, base + 2, base - 1], img: "",
        });
      }
    });
  return makeCatalog(cards);
}
