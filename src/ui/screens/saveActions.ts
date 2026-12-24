/** What the settings do with a whole save: check one before it replaces the player's, and start over. Pure. */
import type { ClubProfile } from "../../club/crest";
import { importSave, newSave, SAVE_VERSION, type Save } from "../../core/save";

export type ImportCheck =
  | { ok: true; save: Save; club: ClubProfile; cards: number; coins: number; division: number }
  | { ok: false; reason: string };

const DAMAGED = "Ce texte n’est pas une sauvegarde entière. Copie-le en entier, puis réessaie.";
const NEWER = "Cette sauvegarde vient d’une version plus récente. Mets d’abord le jeu à jour.";
const NO_CLUB = "Cette sauvegarde n’a pas encore de club.";

/** The version written in a text that `importSave` has refused; null when it cannot be read. */
function versionOf(text: string): number | null {
  try {
    const bin = atob(text.trim());
    const v = (JSON.parse(bin.slice(bin.indexOf("\n") + 1)) as { v?: unknown }).v;
    return typeof v === "number" ? v : null;
  } catch {
    return null;
  }
}

/** What a pasted text holds, so that the player sees it before anything is replaced. Changes nothing. */
export function checkImport(text: string): ImportCheck {
  let save: Save;
  try {
    save = importSave(text);
  } catch {
    return { ok: false, reason: (versionOf(text) ?? 0) > SAVE_VERSION ? NEWER : DAMAGED };
  }
  if (!save.club) return { ok: false, reason: NO_CLUB };
  return { ok: true, save, club: save.club, cards: Object.keys(save.owned).length, coins: save.coins, division: save.division };
}

/** The save to write for an import: what this phone has already shown is not shown again. */
export const imported = (here: Save, next: Save): Save => ({ ...next, seen: [...new Set([...here.seen, ...next.seen])] });

/** A new game on the same phone: the settings and what has been read stay. */
export const freshStart = (save: Save, now: number): Save => ({ ...newSave(now), settings: save.settings, seen: save.seen });

const bare = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").replace(/’/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

/** The club's name typed to confirm: what a phone's keyboard makes of it is accepted. */
export const sameName = (typed: string, name: string): boolean => bare(typed) === bare(name);
