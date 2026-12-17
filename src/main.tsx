import { App as CapApp } from "@capacitor/app";
import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import "./app/fonts.css";
import { App } from "./app/App";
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

// Not awaited: the first render does not wait for the save or the catalog.
initGame().catch((e) => console.warn("Chargement du jeu impossible.", e));

createRoot(document.getElementById("root")!).render(<App />);
