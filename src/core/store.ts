import { App } from "@capacitor/app";
import { create } from "zustand";
import { useNav, type NavAction } from "../app/nav";
import { removeCard } from "../club/squad";
import { loadCatalog, type Catalog } from "../data/catalog";
import { prunePending } from "../economy/packs";
import { migrate, newSave, type Save } from "./save";
import { saveStorage } from "./storage";

export interface GameState {
  save: Save;
  catalog: Catalog | null;
  ready: boolean;
  /** The save has been read: its settings and its club can be trusted. */
  saveRead: boolean;
  /** The game could not load; `initGame` tries again. */
  failed: boolean;
  /** Raw text of the last save that could not be read, kept so it stays exportable, at this launch or a later one. */
  brokenSave: string | null;
  update(fn: (s: Save) => Save): void;
  flush(): Promise<void>;
  /**
   * Writes another save over this one: an import, or a new start. False, with nothing changed, when the phone would
   * not write it. The game is then restarted by the caller.
   */
  replaceSave(next: Save): Promise<boolean>;
}

declare global {
  interface Window {
    /** Dev only: hooks for the Playwright scripts. */
    __fc?: {
      getSave(): Save;
      setSave(s: unknown): void;
      go(a: NavAction): void;
      /** The opening on screen (PackOpening.tsx), to go from one of its labels to another. */
      opening?: gsap.core.Timeline;
    };
  }
}

const WRITE_DELAY_MS = 400;
const RETRY_DELAY_MS = 2000;

const storage = saveStorage();
const brokenStorage = saveStorage("fc-save-broken");
/** An unreadable save whose copy could not be written yet: the save is not written over before it is. */
let toKeep: string | null = null;

async function keepBroken(): Promise<void> {
  if (toKeep === null) return;
  await brokenStorage.write(toKeep);
  toKeep = null;
}
let timer: ReturnType<typeof setTimeout> | undefined;
let failing = false;

function schedule(delay: number): void {
  clearTimeout(timer);
  timer = setTimeout(() => void useGame.getState().flush(), delay);
}

export const useGame = create<GameState>((set, get) => ({
  save: newSave(Date.now()),
  catalog: null,
  ready: false,
  saveRead: false,
  failed: false,
  brokenSave: null,
  update: (fn) => {
    set((st) => ({ save: fn(st.save) }));
    schedule(WRITE_DELAY_MS);
  },
  flush: async () => {
    clearTimeout(timer);
    try {
      await keepBroken();
      await storage.write(JSON.stringify(get().save));
      failing = false;
    } catch (e) {
      // One warning per streak of failures; the state is kept and the write is retried.
      if (!failing) console.warn("Écriture de la sauvegarde impossible, nouvel essai.", e);
      failing = true;
      schedule(RETRY_DELAY_MS);
    }
  },
  replaceSave: async (next) => {
    clearTimeout(timer);
    try {
      await keepBroken();
      await storage.write(JSON.stringify(next));
    } catch (e) {
      console.warn("Remplacement de la sauvegarde impossible.", e);
      schedule(WRITE_DELAY_MS);
      return false;
    }
    set({ save: next });
    return true;
  },
}));

// Not before the save has been read: what is in memory until then would be written over it.
void App.addListener("pause", () => {
  if (useGame.getState().saveRead) void useGame.getState().flush();
}).catch(() => {});

async function readSave(): Promise<void> {
  const text = await storage.read();
  if (text === null) {
    useGame.setState({ save: newSave(Date.now()) });
  } else {
    try {
      useGame.setState({ save: migrate(JSON.parse(text)) });
    } catch {
      useGame.setState({ brokenSave: text, save: newSave(Date.now()) });
      toKeep = text;
      await keepBroken().catch((e) => console.warn("Copie de la sauvegarde abîmée impossible, nouvel essai.", e));
      useGame.setState({ saveRead: true });
      return;
    }
  }
  const kept = await brokenStorage.read().catch(() => null);
  if (kept !== null) useGame.setState({ brokenSave: kept });
  useGame.setState({ saveRead: true });
}

/** A card that is no longer in the catalogue leaves the teams; the player's collection keeps its entry. */
function pruneSquads(catalog: Catalog): void {
  const { foot } = useGame.getState().save.squads;
  let kept = foot;
  for (const id of [...foot.xi, ...foot.bench]) {
    if (id !== null && !catalog.byId.has(id)) kept = removeCard(kept, id);
  }
  if (kept !== foot) useGame.getState().update((s) => ({ ...s, squads: { ...s.squads, foot: kept } }));
}

/** A card that is no longer in the catalogue leaves the packs waiting to be opened. */
function pruneWaitingPacks(catalog: Catalog): void {
  const { pending } = useGame.getState().save;
  const kept = prunePending(pending, catalog);
  if (kept !== pending) useGame.getState().update((s) => ({ ...s, pending: kept }));
}

/** Reads the save, then the catalogue. After a failure it can be called again: the save is read once only. */
export async function initGame(): Promise<void> {
  useGame.setState({ failed: false });
  try {
    if (!useGame.getState().saveRead) await readSave();
    const catalog = await loadCatalog();
    pruneSquads(catalog);
    pruneWaitingPacks(catalog);
    useGame.setState({ catalog, ready: true });
  } catch (e) {
    useGame.setState({ failed: true });
    throw e;
  }
}

if (import.meta.env.DEV && typeof window !== "undefined") {
  window.__fc = {
    getSave: () => useGame.getState().save,
    setSave: (s) => {
      useGame.setState({ save: migrate(s) });
      void useGame.getState().flush();
    },
    go: useNav.getState().go,
  };
}
