import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const write = vi.fn(async (_t: string) => {});
vi.mock("./storage", () => ({ saveStorage: () => ({ read: async () => null, write }) }));
vi.mock("@capacitor/app", () => ({ App: { addListener: async () => ({ remove() {} }) } }));

describe("store", () => {
  beforeEach(() => { vi.useFakeTimers(); write.mockClear(); });
  afterEach(() => vi.useRealTimers());

  it("écrit 400 ms après la dernière modification", async () => {
    const { useGame } = await import("./store");
    useGame.getState().update((s) => ({ ...s, coins: 5 }));
    await vi.advanceTimersByTimeAsync(300);
    useGame.getState().update((s) => ({ ...s, coins: 6 }));
    await vi.advanceTimersByTimeAsync(300);
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(100);
    expect(write).toHaveBeenCalledTimes(1);
    expect(JSON.parse(write.mock.calls[0]![0]).coins).toBe(6);
  });
});
