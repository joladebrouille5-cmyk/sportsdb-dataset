import { describe, expect, it } from "vitest";
import { fixtureCatalog } from "./fixture";
import { openPack } from "./packs";
import { newSave } from "./economy";
import { makeRng } from "./rng";
import { PACK_RATES } from "./constants";

const cat = fixtureCatalog();

describe("openPack", () => {
  it("respects the per-card rates on the free slots", () => {
    const rng = makeRng(1);
    let save = { ...newSave(cat, rng), pityEpic: -1e9, pityMythic: -1e9 };
    const counts = [0, 0, 0, 0, 0];
    let n = 0;
    for (let i = 0; i < 20000; i++) {
      const r = openPack("standard", save, cat, rng);
      save = { ...r.save, pityEpic: -1e9, pityMythic: -1e9 };
      for (const c of r.cards.slice(0, 4)) { counts[c.rarity]++; n++; }
    }
    counts.forEach((k, r) => expect(Math.abs(k / n - PACK_RATES[r])).toBeLessThan(0.005));
  });

  it("guarantees one Peu commun+ in Standard and one Rare+ in Élite", () => {
    const rng = makeRng(2);
    let save = newSave(cat, rng);
    for (let i = 0; i < 2000; i++) {
      const s = openPack("standard", save, cat, rng);
      expect(Math.max(...s.cards.map((c) => c.rarity))).toBeGreaterThanOrEqual(1);
      const e = openPack("elite", s.save, cat, rng);
      expect(Math.max(...e.cards.map((c) => c.rarity))).toBeGreaterThanOrEqual(2);
      save = e.save;
      expect(s.cards).toHaveLength(5);
    }
  });

  it("forces an Épique+ on the 20th pack without one, and a Mythique on the 100th", () => {
    const rng = makeRng(3);
    const base = newSave(cat, rng);
    for (let i = 0; i < 200; i++) {
      const e = openPack("standard", { ...base, pityEpic: 19 }, cat, rng);
      expect(Math.max(...e.cards.map((c) => c.rarity))).toBeGreaterThanOrEqual(3);
      expect(e.save.pityEpic).toBe(0);
      const m = openPack("standard", { ...base, pityMythic: 99 }, cat, rng);
      expect(m.cards.some((c) => c.rarity === 4)).toBe(true);
      expect(m.save.pityMythic).toBe(0);
      expect(m.save.pityEpic).toBe(0);
    }
  });

  it("increments pity counters when nothing big drops", () => {
    const rng = makeRng(4);
    let save = newSave(cat, rng);
    let maxEpic = 0;
    for (let i = 0; i < 500; i++) {
      save = openPack("standard", save, cat, rng).save;
      maxEpic = Math.max(maxEpic, save.pityEpic);
    }
    expect(maxEpic).toBeLessThanOrEqual(19);
    expect(maxEpic).toBeGreaterThan(0);
  });

  it("Sport packs only contain that sport", () => {
    const rng = makeRng(5);
    const save = newSave(cat, rng);
    for (let i = 0; i < 300; i++) for (const c of openPack("sport", save, cat, rng, "mma").cards) expect(c.sport).toBe("mma");
  });

  it("falls back to a lower rarity when a bucket is empty", () => {
    const small = fixtureCatalog();
    small.bucket.catch[4] = [];
    const rng = makeRng(6);
    const r = openPack("sport", { ...newSave(small, rng), pityMythic: 99 }, small, rng, "catch");
    expect(r.cards).toHaveLength(5);
    expect(r.cards.every((c) => c.sport === "catch")).toBe(true);
  });
});
