import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coinHold } from "./coinHold";

describe("les pièces encore en vol", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("chaque envoi ne rend que ses pièces, à son heure", () => {
    let held = 0;
    const hold = coinHold((n) => (held = n), 400);
    hold.add(150);
    vi.advanceTimersByTime(300);
    hold.add(900);
    expect(held).toBe(1050);
    vi.advanceTimersByTime(100);
    expect(held).toBe(900);
    vi.advanceTimersByTime(300);
    expect(held).toBe(0);
  });

  it("ne dit plus rien une fois l'écran quitté", () => {
    const seen: number[] = [];
    const hold = coinHold((n) => seen.push(n), 400);
    hold.add(150);
    hold.clear();
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual([150]);
  });
});
