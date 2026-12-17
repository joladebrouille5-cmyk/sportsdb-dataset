import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import "./app/fonts.css";
import { App } from "./app/App";
import { initGame } from "./core/store";

// Light system-bar icons on the dark background; insets come from the capacitor.config.json plugin settings.
void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});

// Not awaited: the first render does not wait for the save or the catalog.
initGame().catch((e) => console.warn("Chargement du jeu impossible.", e));

createRoot(document.getElementById("root")!).render(<App />);
