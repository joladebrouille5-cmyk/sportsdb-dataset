import { describe, expect, it } from "vitest";
import { fixtureCatalog } from "./fixture";
import { addCards, buyPack, claimDaily, craft, loadSave, newSave } from "./economy";
import { validateDeck } from "./deck";
import { makeRng } from "./rng";
import type { Save } from "./types";

const cat = fixtureCatalog();
const rng = makeRng(9);

describe("economy", () => {
  it("new save: 14 starter cards (C/PC), 3 packs, a valid 12-card deck", () => {
    const s = newSave(cat, rng);
    const ids = Object.keys(s.owned).map(Number);
    expect(ids).toHaveLength(14);
    ids.forEach((id) => expect(cat.byId.get(id)!.rarity).toBeLessThanOrEqual(1));
    expect(s.unopened).toHaveLength(3);
    expect(validateDeck(s.deck, s, cat).ok).toBe(true);
  });

  it("an old v1 save (10 cards, a team, no deck) is migrated: 12+ cards and a valid deck", () => {
    const old = newSave(cat, rng) as Partial<Save> & Save;
    const ten = Object.fromEntries(Object.keys(old.owned).slice(0, 10).map((id) => [id, 1]));
    const raw = JSON.stringify({ ...old, owned: ten, deck: undefined, team: Object.keys(ten).slice(0, 5).map(Number), coins: 77 });
    const s = loadSave(raw, cat, rng);
    expect(s.coins).toBe(77);
    expect(Object.keys(s.owned).length).toBeGreaterThanOrEqual(12);
    Object.keys(ten).forEach((id) => expect(s.owned[+id]).toBe(1));
    expect(validateDeck(s.deck, s, cat).ok).toBe(true);
  });

  it("duplicates become dust", () => {
    const s = newSave(cat, rng);
    const owned = Number(Object.keys(s.owned)[0]);
    const mythic = cat.bucket.all[4][0].id;
    const r1 = addCards(s, [owned, mythic], cat);
    expect(r1.results[0]).toMatchObject({ isNew: false });
    expect(r1.results[1]).toMatchObject({ isNew: true, dust: 0 });
    const r2 = addCards(r1.save, [mythic], cat);
    expect(r2.results[0]).toMatchObject({ isNew: false, dust: 800 });
    expect(r2.save.dust - r1.save.dust).toBe(800);
  });

  it("crafting a Mythique costs 6400 and fails below", () => {
    const s = newSave(cat, rng);
    const id = cat.bucket.all[4][1].id;
    expect(craft({ ...s, dust: 6399 }, id, cat)).toBeNull();
    const ok = craft({ ...s, dust: 6400 }, id, cat)!;
    expect(ok.dust).toBe(0);
    expect(ok.owned[id]).toBe(1);
    expect(craft(ok, id, cat)).toBeNull(); // already owned
  });

  it("one daily pack per calendar day", () => {
    const s = { ...newSave(cat, rng), lastDaily: "" };
    const a = claimDaily(s, "2026-12-16");
    expect(a.unopened.length).toBe(s.unopened.length + 1);
    expect(claimDaily(a, "2026-12-16")).toBe(a);
    expect(claimDaily(a, "2026-12-17").unopened.length).toBe(a.unopened.length + 1);
  });

  it("buyPack needs coins", () => {
    const s = { ...newSave(cat, rng), coins: 99 };
    expect(buyPack(s, "standard")).toBeNull();
    const b = buyPack({ ...s, coins: 150 }, "sport", "foot")!;
    expect(b.coins).toBe(0);
    expect(b.unopened.at(-1)).toEqual({ kind: "sport", sport: "foot" });
  });

  it("corrupted save -> fresh save", () => {
    for (const raw of ["garbage", "{}", '{"v":7}', null]) {
      const s = loadSave(raw, cat, rng);
      expect(Object.keys(s.owned)).toHaveLength(14);
      expect(s.unopened).toHaveLength(3);
    }
  });

  it("a damaged save keeps what is usable and drops the rest instead of crashing the app", () => {
    const base = newSave(cat, rng);
    const other = cat.cards.find((c) => !base.owned[c.id])!.id;
    const raw = JSON.stringify({
      ...base,
      coins: -50,
      dust: 12.7,
      owned: { ...base.owned, [other]: "yes", 999999: 1 },
      unopened: [{ kind: "standard" }, { kind: "legendary" }, null, 5, { kind: "sport", sport: "golf" }, { kind: "sport", sport: "mma" }, { kind: "elite" }],
      missions: { day: "2026-12-16", list: [{ id: "removed-mission", prog: 0, done: false }], bonus: false },
      career: ["quartier-1", 7, null],
      deck: [1, "x", null, 2.5],
      wins: "many",
    });
    const s = loadSave(raw, cat, rng);
    expect(s.coins).toBe(0);
    expect(s.dust).toBe(12);
    expect(s.wins).toBe(0);
    expect(s.owned[other]).toBeUndefined();
    expect(s.owned[999999]).toBeUndefined();
    expect(Object.keys(s.owned)).toHaveLength(14);
    expect(s.unopened).toEqual([{ kind: "standard" }, { kind: "standard" }, { kind: "sport", sport: "mma" }, { kind: "elite" }]);
    expect(s.career).toEqual(["quartier-1"]);
    expect(s.missions).toBeUndefined();
    expect(validateDeck(s.deck, s, cat).ok).toBe(true);
  });

  it("valid save survives a round trip", () => {
    const s = { ...newSave(cat, rng), coins: 321 };
    expect(loadSave(JSON.stringify(s), cat, rng)).toEqual(s);
  });
});

describe("validateDeck", () => {
  it("12 distinct owned cards", () => {
    const s = newSave(cat, rng);
    const ids = Object.keys(s.owned).map(Number);
    expect(validateDeck(ids.slice(0, 12), s, cat).ok).toBe(true);
    expect(validateDeck(ids.slice(0, 11), s, cat).ok).toBe(false);
    expect(validateDeck([...ids.slice(0, 11), ids[0]], s, cat).ok).toBe(false);
    expect(validateDeck(ids.slice(0, 12), { ...s, owned: {} }, cat).ok).toBe(false);
  });
});
