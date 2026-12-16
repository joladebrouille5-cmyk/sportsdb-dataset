import { createRoot } from "react-dom/client";
import "@fontsource/oswald/500.css";
import "@fontsource/oswald/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/800.css";
import { App } from "./ui/App";
import "./ui/app.css";

createRoot(document.getElementById("root")!).render(<App />);
