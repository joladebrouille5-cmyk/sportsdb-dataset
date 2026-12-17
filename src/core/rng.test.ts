import { describe, expect, it } from "vitest";
import { hashSeed, makeRng } from "./rng";

describe("rng", () => {
  it("même graine, même suite", () => {
    const a = makeRng(42), b = makeRng(42);
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });
  it("fork(a) et fork(b) divergent, sans avancer le parent", () => {
    const r = makeRng(7);
    const before = makeRng(7).next();
    const a = r.fork("a"), b = r.fork("b");
    expect(a.next()).not.toBe(b.next());
    expect(r.next()).toBe(before);
  });
  it("int est inclusif aux deux bouts", () => {
    const r = makeRng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(r.int(3, 5));
    expect([...seen].sort()).toEqual([3, 4, 5]);
  });
  it("weighted respecte les poids à ±2 %", () => {
    const r = makeRng(123), n = 100_000;
    const count = { a: 0, b: 0, c: 0 };
    const items = [["a", 1], ["b", 2], ["c", 7]] as const;
    for (let i = 0; i < n; i++) count[r.weighted(items, (t) => t[1])[0]]++;
    expect(Math.abs(count.a / n - 0.1)).toBeLessThan(0.02);
    expect(Math.abs(count.b / n - 0.2)).toBeLessThan(0.02);
    expect(Math.abs(count.c / n - 0.7)).toBeLessThan(0.02);
  });
  it("poisson(2.7) a une moyenne de 2,7 ± 0,05", () => {
    const r = makeRng(99), n = 100_000;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += r.poisson(2.7);
    expect(Math.abs(sum / n - 2.7)).toBeLessThan(0.05);
  });
  it("pick et weighted lèvent sur tableau vide", () => {
    const r = makeRng(1);
    expect(() => r.pick([])).toThrow();
    expect(() => r.weighted([], () => 1)).toThrow();
    expect(() => r.weighted([1], () => 0)).toThrow();
  });
  it("shuffle garde les éléments", () => {
    expect(makeRng(5).shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
  it("hashSeed est stable et non signé", () => {
    expect(hashSeed("a", 1)).toBe(hashSeed("a", 1));
    expect(hashSeed("a", 1)).not.toBe(hashSeed("a", 2));
    expect(hashSeed("x")).toBeGreaterThanOrEqual(0);
  });
});
