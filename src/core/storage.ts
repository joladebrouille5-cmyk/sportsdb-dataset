import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

export interface SaveStorage { read(): Promise<string | null>; write(text: string): Promise<void> }

/**
 * Preferences on Android, localStorage on the web. The key parameter exists so an unreadable
 * save can also be kept under "fc-save-broken".
 */
export function saveStorage(key = "fc-save"): SaveStorage {
  if (Capacitor.isNativePlatform()) {
    return {
      read: async () => (await Preferences.get({ key })).value,
      write: async (value) => { await Preferences.set({ key, value }); },
    };
  }
  return {
    read: async () => localStorage.getItem(key),
    write: async (value) => { localStorage.setItem(key, value); },
  };
}
