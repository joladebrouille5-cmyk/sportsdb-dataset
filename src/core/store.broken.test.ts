/** What can destroy a save: one that cannot be read, a write that fails, a replacement. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSave } from "./save";

/** The phone's storage, one text per key; a key in `refused` cannot be written. */
const disk = new Map<string, string>();
const refused = new Set<string>();
const pause: (() => void)[] = [];
vi.mock("./storage", () => ({
  saveStorage: (key = "fc-save") => ({
    read: async () => disk.get(key) ?? null,
    write: async (text: string) => {
      if (refused.has(key)) throw new Error("plein");
      disk.set(key, text);
    },
  }),
}));
vi.mock("../data/catalog", () => ({ loadCatalog: async () => ({ byId: new Map() }) }));
vi.mock("@capacitor/app", () => ({
  App: { addListener: async (_: string, fn: () => void) => (pause.push(fn), { remove() {} }) },
}));

/** A game just opened on this storage. */
async function open() {
  vi.resetModules();
  const store = await import("./store");
  await store.initGame();
  return store.useGame;
}

describe("sauvegarde illisible", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    disk.clear();
    refused.clear();
    pause.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("est mise de côté, et reste exportable aux lancements suivants", async () => {
    disk.set("fc-save", "{abîmé");
    let game = await open();
    expect(game.getState().brokenSave).toBe("{abîmé");
    game.getState().update((s) => ({ ...s, coins: 7 }));
    await vi.advanceTimersByTimeAsync(400);
    expect(JSON.parse(disk.get("fc-save")!).coins).toBe(7);
    expect(disk.get("fc-save-broken")).toBe("{abîmé");
    game = await open();
    expect(game.getState().brokenSave).toBe("{abîmé");
    expect(game.getState().save.coins).toBe(7);
  });

  it("n'est pas écrasée tant que sa copie n'a pas pu être écrite", async () => {
    disk.set("fc-save", "{abîmé");
    refused.add("fc-save-broken");
    const game = await open();
    game.getState().update((s) => ({ ...s, coins: 7 }));
    await vi.advanceTimersByTimeAsync(5000);
    expect(disk.get("fc-save")).toBe("{abîmé");
    expect(await game.getState().replaceSave(newSave(1))).toBe(false);
    expect(disk.get("fc-save")).toBe("{abîmé");
    refused.clear();
    await vi.advanceTimersByTimeAsync(5000);
    expect(disk.get("fc-save-broken")).toBe("{abîmé");
    expect(JSON.parse(disk.get("fc-save")!).coins).toBe(7);
  });

  it("une mise en arrière-plan pendant la lecture n'écrit rien par-dessus", async () => {
    disk.set("fc-save", JSON.stringify({ ...newSave(1), coins: 4321 }));
    vi.resetModules();
    const { useGame } = await import("./store");
    pause.forEach((fn) => fn());
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(disk.get("fc-save")!).coins).toBe(4321);
    expect(useGame.getState().saveRead).toBe(false);
  });
});

describe("remplacer la sauvegarde", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    disk.clear();
    refused.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("écrit la nouvelle, et l'écriture en attente de l'ancienne ne revient pas dessus", async () => {
    const game = await open();
    game.getState().update((s) => ({ ...s, coins: 5 }));
    expect(await game.getState().replaceSave({ ...newSave(1), coins: 900 })).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(JSON.parse(disk.get("fc-save")!).coins).toBe(900);
    expect(game.getState().save.coins).toBe(900);
  });

  it("ne change rien si le téléphone refuse d'écrire", async () => {
    const game = await open();
    game.getState().update((s) => ({ ...s, coins: 5 }));
    await vi.advanceTimersByTimeAsync(400);
    refused.add("fc-save");
    expect(await game.getState().replaceSave({ ...newSave(1), coins: 900 })).toBe(false);
    expect(game.getState().save.coins).toBe(5);
    expect(JSON.parse(disk.get("fc-save")!).coins).toBe(5);
  });
});
