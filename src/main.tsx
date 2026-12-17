import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import "./app/fonts.css";
import { App } from "./app/App";

// Light system-bar icons on the dark background; insets come from the capacitor.config.json plugin settings.
void SystemBars.setStyle({ style: SystemBarsStyle.Dark }).catch(() => {});

createRoot(document.getElementById("root")!).render(<App />);
