import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const write = vi.fn(async (_t: string) => {});
const loadCatalog = vi.fn(async () => ({}) as never);
vi.mock("../data/catalog", () => ({ loadCatalog: () => loadCatalog() }));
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

  it("dit quand les données ne se chargent pas, et recharge à la demande", async () => {
    const { initGame, useGame } = await import("./store");
    loadCatalog.mockRejectedValueOnce(new Error("réseau"));
    await expect(initGame()).rejects.toThrow("réseau");
    expect(useGame.getState()).toMatchObject({ saveRead: true, failed: true, ready: false });
    useGame.getState().update((s) => ({ ...s, coins: 9 }));
    await initGame();
    expect(useGame.getState()).toMatchObject({ failed: false, ready: true });
    // The save is read once: a second attempt does not undo what changed since.
    expect(useGame.getState().save.coins).toBe(9);
  });

  it("retire de l'équipe les cartes qui ont quitté le catalogue", async () => {
    const { initGame, useGame } = await import("./store");
    const xi = ["kept", "gone", ...Array(9).fill(null)];
    useGame.setState({ saveRead: true });
    useGame.getState().update((s) => ({
      ...s, squads: { foot: { formation: "4-4-2", xi, bench: ["gone-too", null, null, null, null] } },
    }));
    loadCatalog.mockResolvedValueOnce({ byId: new Map([["kept", {}]]) } as never);
    await initGame();
    expect(useGame.getState().save.squads.foot).toEqual({
      formation: "4-4-2", xi: ["kept", ...Array(10).fill(null)], bench: Array(5).fill(null),
    });
  });

  it("retire des packs en attente les cartes qui ont quitté le catalogue", async () => {
    const { initGame, useGame } = await import("./store");
    const pending = [
      { id: "classique-1", pack: "classique" as const, cards: ["kept", "gone"], best: "gone", at: 1 },
      { id: "elite-2", pack: "elite" as const, cards: ["gone"], best: "gone", at: 1 },
    ];
    useGame.setState({ saveRead: true });
    useGame.getState().update((s) => ({ ...s, pending }));
    loadCatalog.mockResolvedValueOnce({ byId: new Map([["kept", { rarity: 0, note: 60 }]]) } as never);
    await initGame();
    expect(useGame.getState().save.pending).toEqual([{ ...pending[0], cards: ["kept"], best: "kept" }]);
  });
});
