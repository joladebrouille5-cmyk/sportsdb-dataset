import { describe, expect, it } from "vitest";
import { FLAG, STRIPS, stripAt } from "./flag";

const times = Array.from({ length: 40 }, (_, i) => i * 0.031);
const width = FLAG.width / STRIPS;

describe("the flag in the wind", () => {
  it("joins the edges of neighbouring strips: no step on the top of the flag", () => {
    for (const t of times) {
      for (let i = 1; i < STRIPS; i++) {
        const [a, b] = [stripAt(i - 1, t), stripAt(i, t)];
        const slope = (deg: number) => Math.tan((deg * Math.PI) / 180) * (width / 2);
        expect(Math.abs(a.y + slope(a.skew) - (b.y - slope(b.skew)))).toBeLessThan(0.35);
      }
    }
  });

  it("is held on the side of the pole and moves most at its free end", () => {
    const sway = (i: number) => Math.max(...times.map((t) => Math.abs(stripAt(i, t).y)));
    expect(sway(0)).toBeLessThan(sway(STRIPS - 1) / 2);
    expect(sway(STRIPS - 1)).toBeLessThanOrEqual(FLAG.wave * 1.2);
  });

  it("shades its folds without ever hiding its colours, each strip taking up the shade where the one before left it", () => {
    for (const t of times) {
      for (let i = 0; i < STRIPS; i++) {
        const { shade } = stripAt(i, t);
        for (const s of shade) {
          expect(s).toBeGreaterThanOrEqual(0);
          expect(s).toBeLessThanOrEqual(0.42);
        }
        if (i > 0) expect(shade[0]).toBeCloseTo(stripAt(i - 1, t).shade[1], 6);
      }
    }
  });

  it("goes on without a jump: two moments a frame apart are close", () => {
    for (const t of times) expect(Math.abs(stripAt(20, t + 1 / 60).y - stripAt(20, t).y)).toBeLessThan(1);
  });
});
