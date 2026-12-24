// The visual system first: tokens, then element defaults and fonts, then materials.
import "./ui/styles/tokens.css";
import "./ui/styles/base.css";
import "./ui/styles/materials.css";
import { App as CapApp } from "@capacitor/app";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { useNav, type TabId } from "./app/nav";
import type { Settings } from "./core/save";
import { initGame, useGame } from "./core/store";
import { sound } from "./fx/sound";

// Light system-bar icons on the dark background; insets come from the capacitor.config.json plugin settings.
void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});

// Sound: unlocked by the first touch, silent while the app is in the background, volumes from the settings.
document.addEventListener("pointerdown", () => sound.unlock(), { once: true, capture: true });
void CapApp.addListener("pause", () => sound.suspend()).catch(() => {});
void CapApp.addListener("resume", () => sound.resume()).catch(() => {});
const applyVolumes = (s: Settings) => sound.setVolumes({ sfx: s.sfx, ambience: s.ambience });
applyVolumes(useGame.getState().save.settings);
useGame.subscribe((st, prev) => {
  if (st.save.settings !== prev.save.settings) applyVolumes(st.save.settings);
});

// Development: ?kit opens on the review screen of the visual system, ?tab=… on a tab, both without the boot screen.
if (import.meta.env.DEV) {
  const query = new URLSearchParams(location.search);
  const tab = query.get("tab") as TabId | null;
  if (query.has("kit")) useNav.getState().go({ t: "replace", s: { id: "kit" } });
  else if (tab) useNav.getState().go({ t: "tab", tab });
}

// Not awaited: the first render does not wait for the save or the catalog.
initGame().catch((e) => console.warn("Chargement du jeu impossible.", e));

createRoot(document.getElementById("root")!).render(<App />);
