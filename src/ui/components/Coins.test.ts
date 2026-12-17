import { describe, expect, it } from "vitest";
import { rollSpan } from "./Coins";

describe("rollSpan", () => {
  it("rolls up through the next digits when the balance grows", () => {
    expect(rollSpan(2, 7, true)).toEqual([2, 7]);
    expect(rollSpan(6, 0, true)).toEqual([6, 10]); // 6, 7, 8, 9, 0
  });

  it("rolls down when the balance falls", () => {
    expect(rollSpan(7, 2, false)).toEqual([7, 2]);
    expect(rollSpan(0, 5, false)).toEqual([10, 5]); // 0, 9, 8, 7, 6, 5
  });

  it("leaves a digit that does not change", () => {
    expect(rollSpan(4, 4, true)).toEqual([4, 4]);
    expect(rollSpan(4, 4, false)).toEqual([4, 4]);
  });

  it("goes on from between two digits, wherever the strip stood", () => {
    expect(rollSpan(13.5, 6, true)).toEqual([3.5, 6]);
    expect(rollSpan(9.5, 0, true)).toEqual([9.5, 10]);
    expect(rollSpan(0.5, 9, false)).toEqual([10.5, 9]);
  });

  it("never turns more than nine rows", () => {
    for (let at = 0; at < 10; at++) {
      for (let digit = 0; digit < 10; digit++) {
        for (const up of [true, false]) {
          const [from, to] = rollSpan(at, digit, up);
          expect(Math.abs(to - from)).toBeLessThanOrEqual(9);
          expect(((to % 10) + 10) % 10).toBe(digit);
          expect(up ? to >= from : to <= from).toBe(true);
        }
      }
    }
  });
});
