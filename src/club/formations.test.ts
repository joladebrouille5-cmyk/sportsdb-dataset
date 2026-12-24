import { describe, expect, it } from "vitest";
import { FORMATION_IDS, FORMATIONS } from "./formations";

describe.each(FORMATION_IDS)("formation %s", (id) => {
  const slots = FORMATIONS[id];
  const count = (...pos: string[]) => slots.filter((s) => pos.includes(s.pos)).length;

  it("a 11 créneaux, et un seul gardien, en premier", () => {
    expect(slots).toHaveLength(11);
    expect(count("G")).toBe(1);
    expect(slots[0]!.pos).toBe("G");
  });
  it("a le nombre de défenseurs et d'attaquants qu'elle annonce", () => {
    expect(count("DD", "DC", "DG")).toBe(Number(id.split("-")[0]));
    expect(count("BU") + (id === "4-3-3" ? count("AD", "AG") : 0)).toBe(Number(id.split("-").at(-1)));
  });
  it("relie les créneaux dans les deux sens, au moins deux fois chacun", () => {
    slots.forEach((s, i) => {
      expect(s.links.length, `${s.pos} ${i}`).toBeGreaterThanOrEqual(2);
      expect(new Set(s.links).size).toBe(s.links.length);
      expect(s.links).not.toContain(i);
      for (const j of s.links) expect(slots[j]!.links, `${i}-${j}`).toContain(i);
    });
  });
  it("forme un seul ensemble relié", () => {
    const seen = new Set([0]);
    for (const i of seen) for (const j of slots[i]!.links) seen.add(j);
    expect(seen.size).toBe(11);
  });
  it("relie le gardien à ses défenseurs centraux seulement", () => {
    expect(slots[0]!.links.map((i) => slots[i]!.pos)).toEqual(Array(count("DC")).fill("DC"));
  });
  it("tient sur le terrain sans que deux cartes se recouvrent", () => {
    slots.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(10);
      expect(a.x).toBeLessThanOrEqual(90);
      expect(a.y).toBeGreaterThanOrEqual(8);
      expect(a.y).toBeLessThanOrEqual(92);
      for (const b of slots.slice(i + 1)) {
        const apart = Math.abs(a.x - b.x) >= 19 || Math.abs(a.y - b.y) >= 19;
        expect(apart, `${a.pos}(${a.x},${a.y}) / ${b.pos}(${b.x},${b.y})`).toBe(true);
      }
    });
  });
  it("met la droite à droite, la gauche à gauche, le gardien derrière", () => {
    for (const s of slots) {
      if (s.pos === "DD" || s.pos === "AD") expect(s.x).toBeGreaterThan(50);
      if (s.pos === "DG" || s.pos === "AG") expect(s.x).toBeLessThan(50);
      expect(s.y).toBeLessThanOrEqual(slots[0]!.y);
    }
  });
});
