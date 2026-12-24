import { describe, expect, it } from "vitest";
import { approach, recentre, tiltFromAttitude, tiltFromPointer, tiltTransform } from "./tilt";

const box = { left: 100, top: 200, width: 280, height: 400 };

describe("tiltFromPointer", () => {
  it("is flat at the centre and full on the edges", () => {
    expect(tiltFromPointer(240, 400, box)).toEqual({ x: 0, y: 0 });
    expect(tiltFromPointer(380, 600, box)).toEqual({ x: 1, y: 1 });
    expect(tiltFromPointer(100, 200, box)).toEqual({ x: -1, y: -1 });
  });

  it("never leans further than the edge, however far the pointer goes", () => {
    expect(tiltFromPointer(5000, -5000, box)).toEqual({ x: 1, y: -1 });
  });

  it("stays flat on a box that has no size yet", () => {
    expect(tiltFromPointer(100, 200, { ...box, width: 0, height: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe("tiltFromAttitude", () => {
  const rest = { beta: 45, gamma: 0 };

  it("measures the lean from how the phone is held, not from flat on a table", () => {
    expect(tiltFromAttitude(rest, rest)).toEqual({ x: 0, y: 0 });
    expect(tiltFromAttitude({ beta: 45, gamma: 11 }, rest)).toEqual({ x: 0.5, y: 0 });
    expect(tiltFromAttitude({ beta: 34, gamma: 0 }, rest)).toEqual({ x: 0, y: -0.5 });
  });

  it("stops at a full lean", () => {
    expect(tiltFromAttitude({ beta: 170, gamma: -85 }, rest)).toEqual({ x: -1, y: 1 });
  });

  it("takes the short way round when the angle jumps from 180° to −180°", () => {
    const { y } = tiltFromAttitude({ beta: -179, gamma: 0 }, { beta: 179, gamma: 0 });
    expect(y).toBeCloseTo(2 / 22, 6);
  });

  it("follows the screen when the phone is on its side", () => {
    const lean = { beta: 56, gamma: 0 };
    expect(tiltFromAttitude(lean, rest, 90)).toEqual({ x: 0.5, y: 0 });
    expect(tiltFromAttitude(lean, rest, 270)).toEqual({ x: -0.5, y: 0 });
    expect(tiltFromAttitude(lean, rest, 180)).toEqual({ x: 0, y: -0.5 });
  });
});

describe("recentre", () => {
  it("drifts towards the way the phone is held now, and gets there", () => {
    const now = { beta: 10, gamma: 30 };
    const soon = recentre({ beta: 45, gamma: 0 }, now, 100);
    expect(soon.beta).toBeLessThan(45);
    expect(soon.beta).toBeGreaterThan(40);
    const later = recentre({ beta: 45, gamma: 0 }, now, 60_000);
    expect(later.beta).toBeCloseTo(10, 3);
    expect(later.gamma).toBeCloseTo(30, 3);
  });
});

describe("approach", () => {
  it("covers the same distance in one long frame as in several short ones", () => {
    const target = { x: 1, y: -1 };
    const long = approach({ x: 0, y: 0 }, target, 48);
    let short = { x: 0, y: 0 };
    for (let i = 0; i < 3; i++) short = approach(short, target, 16);
    expect(short.x).toBeCloseTo(long.x, 6);
    expect(short.y).toBeCloseTo(long.y, 6);
  });

  it("lands exactly on its target, so the loop can stop", () => {
    const target = { x: 0.4, y: 0 };
    let at = { x: 0, y: 0 };
    let frames = 0;
    while (at !== target && frames < 200) {
      at = approach(at, target, 16);
      frames++;
    }
    expect(at).toBe(target);
    expect(frames).toBeLessThan(60);
  });
});

describe("tiltTransform", () => {
  it("turns by max degrees at most, the side under the pointer going down", () => {
    expect(tiltTransform({ x: 1, y: 0 }, 12)).toBe("rotateX(0.00deg) rotateY(12.00deg)");
    expect(tiltTransform({ x: 0, y: 1 }, 12)).toBe("rotateX(-12.00deg) rotateY(0.00deg)");
    expect(tiltTransform({ x: -0.5, y: -0.5 }, 8)).toBe("rotateX(4.00deg) rotateY(-4.00deg)");
  });
});
