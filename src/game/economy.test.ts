import { describe, expect, it } from "vitest";
import { fixtureCatalog } from "./fixture";
import { addCards, buyPack, claimDaily, craft, loadSave, newSave } from "./economy";
import { validateTeam } from "./team";
import { makeRng } from "./rng";

const cat = fixtureCatalog();
const rng = makeRng(9);

describe("economy", () => {
  it("new save: 10 starter cards (C/PC), 3 packs, a valid team", () => {
    const s = newSave(cat, rng);
    const ids = Object.keys(s.owned).map(Number);
    expect(ids).toHaveLength(10);
    ids.forEach((id) => expect(cat.byId.get(id)!.rarity).toBeLessThanOrEqual(1));
    expect(s.unopened).toHaveLength(3);
    expect(validateTeam(s.team, s, cat).ok).toBe(true);
  });

  it("starter team uses the budget: no valid swap gives a stronger team than a cheapest-5 pick", () => {
    const s = newSave(cat, rng);
    const cost = s.team.reduce((a, id) => a + cat.byId.get(id)!.cost, 0);
    const cheapest = Object.keys(s.owned).map((id) => cat.byId.get(+id)!).sort((a, b) => a.cost - b.cost).slice(0, 5);
    expect(cost).toBeGreaterThanOrEqual(cheapest.reduce((a, c) => a + c.cost, 0));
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
      expect(Object.keys(s.owned)).toHaveLength(10);
      expect(s.unopened).toHaveLength(3);
    }
  });

  it("valid save survives a round trip", () => {
    const s = { ...newSave(cat, rng), coins: 321 };
    expect(loadSave(JSON.stringify(s), cat, rng)).toEqual(s);
  });
});

describe("validateTeam", () => {
  const s = newSave(cat, rng);
  const all = Object.fromEntries(cat.cards.map((c) => [c.id, 1]));
  const full = { ...s, owned: all };
  it("rejects 4 cards, over budget, unowned, duplicates", () => {
    const cheap = cat.cards.filter((c) => c.cost === 1).slice(0, 5).map((c) => c.id);
    expect(validateTeam(cheap, full, cat).ok).toBe(true);
    expect(validateTeam(cheap.slice(0, 4), full, cat).ok).toBe(false);
    const fives = cat.bucket.all[4].slice(0, 3).map((c) => c.id);
    expect(validateTeam([...fives, cheap[0], cheap[1]], full, cat).ok).toBe(false); // 17
    expect(validateTeam([cheap[0], cheap[0], cheap[1], cheap[2], cheap[3]], full, cat).ok).toBe(false);
    expect(validateTeam(cheap, { ...s, owned: {} }, cat).ok).toBe(false);
  });
});
