import { makeCatalog } from "./cards";
import type { Card, Rarity, Sport } from "./types";

/** Synthetic catalogue for tests: shares per rarity like the real one, v2 schema. */
export function fixtureCatalog(): ReturnType<typeof makeCatalog> {
  const sports: Sport[] = ["foot", "basket", "mma", "catch"];
  const counts = [55, 25, 12, 6, 2];
  const abilities = [null, { name: "Régulier", text: "+1 si posée au tour 1 ou 2." }, { name: "Mur", text: "Les adverses ici ont −2." },
    { name: "Intimidation", text: "Les adverses ici ont −3." }, { name: "Ballon d’or", text: "Toutes tes cartes +1." }];
  const cards: Card[] = [];
  let id = 1;
  for (const sport of sports)
    counts.forEach((n, r) => {
      for (let i = 0; i < n; i++) {
        const note = 45 + r * 12 + (i % 7);
        cards.push({
          id: id++, pid: `p${id}`, name: `${sport}-${r}-${i}`, sport, pos: "X", team: "T", rarity: r as Rarity, note,
          cost: r === 4 ? 6 : r === 3 ? 5 : r === 2 ? 4 : 1 + (i % 3),
          stats: { VIT: note + (i % 5) * 3, TEC: note - 4, PUI: note + 2 }, ability: abilities[r], img: "",
        });
      }
    });
  return makeCatalog(cards);
}
