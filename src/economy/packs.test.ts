import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORMATIONS } from "../club/formations";
import { makeRng } from "../core/rng";
import { newSave, type Save } from "../core/save";
import { indexCatalog } from "../data/catalog";
import type { Card, Catalog, FootPos, Rarity, RawCatalog } from "../data/types";
import {
  buyPack, claimFreePack, PACKS, packRng, prunePending, revealPack, rollPack, rollWelcome, type PackDef,
} from "./packs";
import { quickSellValue, sellCard } from "./wallet";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const DRAWS = 20_000;

const card = (id: string, rarity: Rarity, note: number, pos: FootPos = "MC"): Card => ({
  id, pid: id, sport: "foot", name: id, short: id, pos, note, rarity, stats: [1, 1, 1], nation: "fr",
  club: "c", league: "l", born: null, img: "", imgHi: null, facts: [],
});
const catalogOf = (cards: Card[]): Catalog =>
  indexCatalog({ version: "t", cards, clubs: {}, leagues: {}, nations: {}, backdrops: [] });

const cardsOf = (ids: string[], c: Catalog = cat) => ids.map((id) => c.byId.get(id)!);
const has = (ids: string[], rarity: Rarity) => cardsOf(ids).filter((c) => c.rarity >= rarity).length;
const worth = (ids: string[]) => cardsOf(ids).reduce((sum, c) => sum + quickSellValue(c), 0);
/** Lowest rarity, then lowest note, first. */
const worstFirst = (a: Card, b: Card) => a.rarity - b.rarity || a.note - b.note;

/** `DRAWS` packs in a row, the pity carried from one to the next. */
function series(def: PackDef, seed: number): { cards: string[]; pity: number }[] {
  const rng = makeRng(seed);
  let pity = 0;
  return Array.from({ length: DRAWS }, () => {
    const out = rollPack(def, rng, cat, pity);
    pity = out.pity;
    return out;
  });
}

const rich: Save = { ...newSave(0), coins: 100_000 };
const buy = (s: Save, pack: Parameters<typeof buyPack>[1] = "classique") => buyPack(s, pack, packRng(s), cat, 1234);
const day = (d: number, h = 12) => new Date(2026, 11, d, h);
const claim = (s: Save, now: Date) => claimFreePack(s, packRng(s), cat, now);

describe("PACKS", () => {
  it("prix, tailles, minimums et taux de chaque pack", () => {
    const row = (p: PackDef) => [p.price, p.size, p.min?.rarity ?? null, p.min?.count ?? 0];
    expect(row(PACKS.classique)).toEqual([1000, 5, 2, 1]);
    expect(row(PACKS.sport)).toEqual([2500, 6, 2, 2]);
    expect(row(PACKS.elite)).toEqual([7500, 5, 3, 1]);
    expect(row(PACKS.gratuit)).toEqual([0, 3, null, 0]);
    expect(PACKS.classique.odds).toEqual([0.6, 0.3, 0.09, 0.01]);
    expect(PACKS.sport.odds).toEqual([0.55, 0.3, 0.13, 0.02]);
    expect(PACKS.elite.odds).toEqual([0.2, 0.4, 0.32, 0.08]);
    expect(PACKS.gratuit.odds).toEqual([0.7, 0.25, 0.045, 0.005]);
    expect([PACKS.bienvenue.price, PACKS.bienvenue.size]).toEqual([0, 16]);
    expect(PACKS.sport.name).toBe("Pack Foot");
    for (const [id, p] of Object.entries(PACKS)) expect(p.id).toBe(id);
  });
});

describe("rollPack", () => {
  const classics = series(PACKS.classique, 1);

  it("chaque Classique a au moins 1 Or, 5 cartes distinctes", () => {
    for (const { cards } of classics) {
      expect(new Set(cards).size).toBe(5);
      expect(has(cards, 2)).toBeGreaterThanOrEqual(1);
    }
  });
  it("entre 1,2 % et 2,6 % d'Élite parmi les cartes, jamais 15 Classiques d'affilée sans Élite", () => {
    let elites = 0;
    let run = 0;
    let longest = 0;
    for (const { cards, pity } of classics) {
      const n = has(cards, 3);
      elites += n;
      run = n > 0 ? 0 : run + 1;
      longest = Math.max(longest, run);
      expect(pity).toBe(run);
    }
    expect(elites / (DRAWS * 5)).toBeGreaterThan(0.012);
    expect(elites / (DRAWS * 5)).toBeLessThan(0.026);
    expect(longest).toBe(14);
  });
  it.each(["classique", "sport", "elite"] as const)("%s : tout revendre rend moins de 0,8 fois le prix", (id) => {
    const def = PACKS[id];
    let total = 0;
    for (const { cards } of series(def, 2)) {
      expect(new Set(cards).size).toBe(def.size);
      expect(has(cards, def.min!.rarity)).toBeGreaterThanOrEqual(def.min!.count);
      total += worth(cards);
    }
    expect(total / DRAWS / def.price).toBeLessThan(0.8);
  });
  it("le Gratuit n'a pas de minimum", () => {
    const rng = makeRng(3);
    const packs = Array.from({ length: 200 }, () => rollPack(PACKS.gratuit, rng, cat, 0).cards);
    expect(packs.every((p) => p.length === 3)).toBe(true);
    expect(packs.some((p) => has(p, 2) === 0)).toBe(true);
  });
  it("le minimum remplace les pires cartes, et elles seules", () => {
    const def: PackDef = { ...PACKS.sport, odds: [0.5, 0.5, 0, 0] };
    for (let seed = 0; seed < 200; seed++) {
      const before = rollPack({ ...def, min: null }, makeRng(seed), cat, 0).cards;
      const after = rollPack(def, makeRng(seed), cat, 0).cards;
      const gone = cardsOf(before.filter((id) => !after.includes(id)));
      const kept = cardsOf(before.filter((id) => after.includes(id)));
      expect(gone).toHaveLength(2);
      for (const g of gone) for (const k of kept) expect(worstFirst(g, k)).toBeLessThanOrEqual(0);
      expect(cardsOf(after.filter((id) => !before.includes(id))).map((c) => c.rarity)).toEqual([2, 2]);
    }
  });
  it("au 15e Classique sans Élite, la pire carte en devient un", () => {
    for (let seed = 0; seed < 200; seed++) {
      const free = rollPack(PACKS.classique, makeRng(seed), cat, 0).cards;
      const due = rollPack(PACKS.classique, makeRng(seed), cat, 14);
      expect(has(due.cards, 3)).toBeGreaterThanOrEqual(1);
      expect(due.pity).toBe(0);
      if (has(free, 3) > 0) continue;
      const gone = cardsOf(free.filter((id) => !due.cards.includes(id)));
      expect(gone).toHaveLength(1);
      for (const k of cardsOf(free)) expect(worstFirst(gone[0]!, k)).toBeLessThanOrEqual(0);
      expect(has(due.cards, 2)).toBeGreaterThanOrEqual(1);
    }
  });
  it("les autres packs ne montent ni ne remettent le compteur de pitié", () => {
    for (const id of ["gratuit", "sport", "elite", "bienvenue"] as const) {
      for (const pity of [0, 9, 14]) expect(rollPack(PACKS[id], makeRng(pity), cat, pity).pity).toBe(pity);
    }
    // And the pity does not apply to them.
    const rng = makeRng(4);
    expect(Array.from({ length: 50 }, () => rollPack(PACKS.sport, rng, cat, 14).cards).some((p) => has(p, 3) === 0))
      .toBe(true);
  });
  it("à tirage égal, chaque carte d'une rareté a ses chances", () => {
    const few = catalogOf([card("a", 0, 52), card("b", 0, 58), card("c", 0, 64)]);
    const def: PackDef = { ...PACKS.gratuit, size: 1, odds: [1, 0, 0, 0] };
    const rng = makeRng(5);
    const seen: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 3000; i++) seen[rollPack(def, rng, few, 0).cards[0]!]!++;
    for (const n of Object.values(seen)) expect(n).toBeGreaterThan(900);
  });
  it("supporte un catalogue pauvre : pas de doublon, pas de blocage", () => {
    const poor = catalogOf([card("b1", 0, 55), card("b2", 0, 56), card("a1", 1, 70), card("o1", 2, 80)]);
    for (let seed = 0; seed < 100; seed++) {
      for (const id of ["classique", "sport", "elite", "gratuit"] as const) {
        const { cards } = rollPack(PACKS[id], makeRng(seed), poor, 14);
        expect(cards).toHaveLength(Math.min(PACKS[id].size, 4));
        expect(new Set(cards).size).toBe(cards.length);
        if (PACKS[id].min) expect(cards).toContain("o1");
      }
    }
    expect(rollPack(PACKS.classique, makeRng(1), catalogOf([]), 0).cards).toEqual([]);
  });
});

describe("rollWelcome", () => {
  const slots = FORMATIONS["4-3-3"];
  const LINE: Record<FootPos, string> = {
    G: "G", DD: "D", DC: "D", DG: "D", MDC: "M", MC: "M", MOC: "M", AD: "A", AG: "A", BU: "A",
  };

  it("16 cartes distinctes : un 4-3-3 sans joueur hors poste, puis 5 remplaçants, un seul Or de champ", () => {
    for (let seed = 0; seed < 500; seed++) {
      const ids = rollWelcome(makeRng(seed), cat);
      expect(new Set(ids).size).toBe(16);
      const cards = cardsOf(ids);
      expect(cards.slice(0, 11).map((c) => c.pos)).toEqual(slots.map((s) => s.pos));
      const lines = cards.map((c) => LINE[c.pos]).sort().join("");
      expect(lines).toBe("AAADDDDDDGGMMMMM");
      const gold = cards.filter((c) => c.rarity >= 2);
      expect(gold.map((c) => c.rarity)).toEqual([2]);
      expect(gold[0]!.pos).not.toBe("G");
    }
  });
});

describe("buyPack", () => {
  it("sans les pièces, ou pour le Gratuit, rien ne change", () => {
    const poor = { ...newSave(0), coins: 999 };
    expect(buy(poor)).toBe(poor);
    expect(buy(rich, "gratuit")).toBe(rich);
    expect(buyPack({ ...rich }, "classique", makeRng(1), catalogOf([]), 0).coins).toBe(rich.coins);
  });
  it("débite et met le pack en attente, sans donner de carte", () => {
    const s = buy({ ...newSave(0), coins: 1000 });
    expect(s.coins).toBe(0);
    expect(s.owned).toEqual({});
    expect(s.economy.opened).toBe(1);
    expect(s.pending).toHaveLength(1);
    const [p] = s.pending;
    expect(p).toMatchObject({ id: "classique-1", pack: "classique", at: 1234 });
    expect(p!.cards).toHaveLength(5);
    const top = [...cardsOf(p!.cards)].sort(worstFirst).at(-1)!;
    expect(worstFirst(cat.byId.get(p!.best)!, top)).toBe(0);
    expect(p!.cards).toContain(p!.best);
    expect(s.economy.pity).toBe(has(p!.cards, 3) > 0 ? 0 : 1);
  });
  it("des ids jamais répétés, même après ouverture", () => {
    let s = buy(buy(rich), "sport");
    s = revealPack(s, s.pending[0]!.id, cat).save;
    s = buy(s);
    const ids = s.pending.map((p) => p.id);
    expect(ids).toEqual(["sport-2", "classique-3"]);
  });
  it("le même état tire le même pack, l'achat suivant un autre", () => {
    expect(buy(rich).pending).toEqual(buy(rich).pending);
    const twice = buy(buy(rich));
    expect(twice.pending[1]!.cards).not.toEqual(twice.pending[0]!.cards);
    expect(buy({ ...rich, createdAt: 1 }).pending[0]!.cards).not.toEqual(buy(rich).pending[0]!.cards);
  });
  it("le pack de bienvenue est gratuit, une seule fois, et jamais à qui possède une carte", () => {
    const s = buy({ ...newSave(0), coins: 0 }, "bienvenue");
    expect(s.coins).toBe(0);
    expect(s.pending[0]).toMatchObject({ id: "bienvenue-1", pack: "bienvenue" });
    expect(s.pending[0]!.cards).toHaveLength(16);
    expect(cat.byId.get(s.pending[0]!.best)!.rarity).toBe(2);
    expect(buy(s, "bienvenue")).toBe(s);
    const opened = revealPack(s, "bienvenue-1", cat).save;
    expect(Object.keys(opened.owned)).toHaveLength(16);
    expect(buy(opened, "bienvenue")).toBe(opened);
  });
  it("le pack de bienvenue ne revient pas à qui a tout vendu, ni après un autre pack", () => {
    let s = revealPack(buy(newSave(0), "bienvenue"), "bienvenue-1", cat).save;
    for (const id of Object.keys(s.owned)) s = sellCard(s, id, cat);
    expect(s.owned).toEqual({});
    expect(s.pending).toEqual([]);
    expect(buy(s, "bienvenue")).toBe(s);
    const claimed = claim(newSave(0), day(10));
    expect(buy(claimed, "bienvenue")).toBe(claimed);
  });
});

describe("claimFreePack", () => {
  it("un pack de 3 cartes par jour", () => {
    const s = claim(newSave(0), day(10, 8));
    expect(s.coins).toBe(newSave(0).coins);
    expect(s.pending[0]).toMatchObject({ id: "gratuit-1", pack: "gratuit", at: day(10, 8).getTime() });
    expect(s.pending[0]!.cards).toHaveLength(3);
    expect(s.economy).toEqual({ pity: 0, freePackDay: "2026-12-10", opened: 1 });
    expect(claim(s, day(10, 23))).toBe(s);
    expect(claim(s, day(11, 0)).pending).toHaveLength(2);
  });
  it("une horloge reculée ne donne rien, même après un retour à la bonne date", () => {
    const s = claim(newSave(0), day(10));
    expect(claim(s, day(9))).toBe(s);
    expect(claim(s, new Date(2025, 0, 1))).toBe(s);
    expect(claim(s, day(10))).toBe(s);
    const ahead = claim(s, day(20));
    expect(claim(ahead, day(11))).toBe(ahead);
  });
  it("une date illisible ou un catalogue vide ne consomment pas le jour", () => {
    const s = newSave(0);
    expect(claim(s, new Date(NaN))).toBe(s);
    expect(claimFreePack(s, makeRng(1), catalogOf([]), day(10))).toBe(s);
  });
});

describe("revealPack", () => {
  it("donne les cartes non vues et retire le pack ; une seconde fois ne fait rien", () => {
    const s = buy(rich);
    const p = s.pending[0]!;
    const out = revealPack(s, p.id, cat);
    expect(out.save.pending).toEqual([]);
    expect(out.duplicates).toEqual([]);
    expect(out.coins).toBe(0);
    expect(out.save.coins).toBe(s.coins);
    expect(out.save.owned).toEqual(Object.fromEntries(p.cards.map((id) => [id, { at: 1234, seen: false }])));
    const again = revealPack(out.save, p.id, cat);
    expect(again).toEqual({ save: out.save, duplicates: [], coins: 0 });
    expect(again.save).toBe(out.save);
    expect(revealPack(s, "nope", cat).save).toBe(s);
  });
  it("un doublon est revendu ; la carte possédée reste telle quelle, dans l'équipe ou non", () => {
    const bought = buy(rich);
    const p = bought.pending[0]!;
    const [first, second] = p.cards as [string, string];
    const s: Save = {
      ...bought,
      owned: { [first]: { at: 1, seen: true }, [second]: { at: 2, seen: true } },
      squads: { foot: { ...bought.squads.foot, xi: [first, ...Array(10).fill(null)] } },
    };
    const out = revealPack(s, p.id, cat);
    expect(out.duplicates).toEqual([first, second]);
    expect(out.coins).toBe(worth([first, second]));
    expect(out.save.coins).toBe(s.coins + out.coins);
    expect(out.save.owned[first]).toEqual({ at: 1, seen: true });
    expect(out.save.squads).toBe(s.squads);
    expect(Object.keys(out.save.owned).sort()).toEqual([...p.cards].sort());
  });
  it("une carte partie du catalogue n'est ni donnée ni payée", () => {
    const s: Save = { ...rich, pending: [{ id: "classique-1", pack: "classique", cards: ["gone"], best: "gone", at: 1 }] };
    const out = revealPack(s, "classique-1", cat);
    expect(out).toMatchObject({ duplicates: [], coins: 0 });
    expect(out.save.owned).toEqual({});
    expect(out.save.pending).toEqual([]);
  });
});

describe("prunePending", () => {
  const few = catalogOf([card("a", 0, 55), card("o", 2, 80), card("p", 2, 82)]);
  const pack = (id: string, cards: string[], best = cards[0]!) => ({ id, pack: "classique" as const, cards, best, at: 1 });

  it("rend la même liste quand toutes les cartes existent", () => {
    const list = [pack("1", ["a", "o"], "o")];
    expect(prunePending(list, few)).toBe(list);
  });
  it("retire les cartes disparues, choisit une autre meilleure carte, et retire les packs vides", () => {
    const list = [pack("1", ["gone", "a", "o", "p"], "gone"), pack("2", ["gone"]), pack("3", ["a", "gone"])];
    expect(prunePending(list, few)).toEqual([pack("1", ["a", "o", "p"], "p"), pack("3", ["a"])]);
  });
});
