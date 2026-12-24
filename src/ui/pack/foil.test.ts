import { describe, expect, it } from "vitest";
import { CUT_FOR, dip, EDGE, follow, OPEN_AT, progressAt, ribbon, timeOf, type Cut } from "./foil";

const pack = { left: 80, width: 212 };
/** A point of the screen at `share` of the way from one edge of the pouch to the other. */
const at = (share: number, y = 100) => ({ x: pack.left + ((EDGE.from + (EDGE.to - EDGE.from) * share) / 106) * pack.width, y });
const none: Cut = { p: 0, dir: 0 };

describe("follow", () => {
  it("la coupe va où va le doigt, de gauche à droite", () => {
    const c = follow(none, at(0), at(0.4), pack)!;
    expect(c.dir).toBe(1);
    expect(c.p).toBeCloseTo(0.4);
  });
  it("et de droite à gauche", () => {
    const c = follow(none, at(1), at(0.7), pack)!;
    expect(c.dir).toBe(-1);
    expect(c.p).toBeCloseTo(0.3);
  });
  it("une touche, un doigt qui tremble ou qui descend ne coupent rien", () => {
    expect(follow(none, at(0.5), at(0.5), pack)).toBeNull();
    expect(follow(none, at(0.5), { x: at(0.5).x + 6, y: 100 }, pack)).toBeNull();
    expect(follow(none, at(0.5), { x: at(0.5).x + 20, y: 190 }, pack)).toBeNull();
  });
  it("reprise : elle garde son sens et ne recule jamais", () => {
    const started: Cut = { p: 0.4, dir: 1 };
    expect(follow(started, at(0.35), at(0.55), pack)!.p).toBeCloseTo(0.55);
    expect(follow(started, at(0.1), at(0.3), pack)!.p).toBe(0.4);
    // The finger that comes back from the other side does not finish it at once.
    expect(follow(started, at(0.95), at(0.8), pack)).toBeNull();
  });
  it("reste entre rien et tout, même si le doigt sort du pack", () => {
    expect(follow(none, at(0), { x: 900, y: 100 }, pack)!.p).toBe(1);
  });
});

describe("la coupe dans le temps", () => {
  it("un temps pour chaque longueur, et l'inverse", () => {
    for (const p of [0, 0.1, 0.35, 0.667, 0.9, 1]) expect(progressAt(timeOf(p))).toBeCloseTo(p, 5);
    expect(timeOf(1)).toBeCloseTo(CUT_FOR);
    expect(timeOf(0)).toBe(0);
  });
  it("se termine seule passé les deux tiers environ", () => {
    expect(OPEN_AT).toBeGreaterThan(0.6);
    expect(OPEN_AT).toBeLessThan(0.72);
  });
});

describe("ribbon", () => {
  const full = EDGE.to - EDGE.from;
  it("part de la pointe de la coupe, à plat", () => {
    const [first] = ribbon(40, 0);
    expect(first).toEqual({ s: 0, x: 0, up: 0, z: 0, angle: expect.any(Number) });
    expect(Math.abs(first!.angle)).toBeLessThan(0.35);
    expect(ribbon(0, 0)).toHaveLength(1);
  });
  it("garde sa longueur : l'aluminium plie, il ne s'étire pas", () => {
    const nodes = ribbon(full, 0);
    expect(nodes.at(-1)!.s).toBeCloseTo(full);
    nodes.slice(1).forEach((n, i) => {
      const a = nodes[i]!;
      expect(Math.hypot(n.x - a.x, n.z - a.z)).toBeLessThanOrEqual(n.s - a.s + 1e-6);
    });
  });
  it("s'enroule vers le joueur en montant, et montre son envers", () => {
    const nodes = ribbon(full, 0);
    expect(Math.max(...nodes.map((n) => n.z))).toBeGreaterThan(12);
    expect(nodes.at(-1)!.up).toBeGreaterThan(20);
    expect(nodes.some((n) => Math.cos(n.angle) < -0.5)).toBe(true);
  });
  it("tient dans sa toile, à toutes les longueurs", () => {
    for (let length = 0; length <= full; length += 5) {
      for (const fly of [0, 0.5, 1]) {
        for (const n of ribbon(length, fly)) {
          expect(Math.abs(n.x)).toBeLessThan(full + 30);
          expect(n.up).toBeGreaterThanOrEqual(0);
          expect(n.up).toBeLessThan(56);
        }
      }
    }
  });
});

describe("dip", () => {
  it("la lèvre du sachet s'ouvre derrière la pointe, et reste fermée devant et à ses bouts", () => {
    expect(dip(50, 0.4, 1)).toBe(0);
    expect(dip(EDGE.from, 0.4, 1)).toBeCloseTo(0);
    expect(dip(20, 0.4, 1)).toBeGreaterThan(0);
    expect(dip(53, 1, 1)).toBeGreaterThan(dip(20, 0.4, 1));
    expect(dip(53, 1, 0)).toBe(0);
  });
});
