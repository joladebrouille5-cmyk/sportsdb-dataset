import { useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { makeCatalog } from "../game/cards";
import { claimDaily, loadSave, todayLocal } from "../game/economy";
import { makeRng } from "../game/rng";
import { SAVE_KEY } from "../game/constants";
import type { Card as CardT, Catalog, Save } from "../game/types";
import { AppCtx, type Screen } from "./store";
import { Home } from "./screens/Home";
import { Shop } from "./screens/Shop";
import { PackOpening } from "./screens/PackOpening";
import { Collection } from "./screens/Collection";
import { Deck } from "./screens/Deck";
import { Match } from "./screens/Match";
import { Preview } from "./screens/Preview";
import { Stadium } from "./Stadium";
import { Stinger, STINGER_COVER_MS } from "./motion";
import { reducedMotion } from "./labels";

const SCREEN_LABEL: Record<Screen, string> = { home: "Accueil", shop: "Boutique", open: "Packs", collection: "Collection", deck: "Mon deck", duel: "Match" };

export function App() {
  const rng = useMemo(() => makeRng(), []);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [save, setSaveState] = useState<Save | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [error, setError] = useState("");
  const [wipe, setWipe] = useState<{ run: number; to: Screen }>({ run: 0, to: "home" });
  const pending = useRef<number | undefined>(undefined);
  /** Screen change behind a broadcast stinger (instant under reduced motion). */
  const goRef = useRef<(s: Screen) => void>(() => {});
  goRef.current = (s: Screen) => {
    if (s === screenRef.current) return;
    window.clearTimeout(pending.current);
    if (reducedMotion()) {
      setScreen(s);
      window.scrollTo(0, 0);
      return;
    }
    setWipe({ run: Date.now(), to: s });
    pending.current = window.setTimeout(() => {
      setScreen(s);
      window.scrollTo(0, 0);
    }, STINGER_COVER_MS);
  };

  useEffect(() => {
    fetch("data/cards.json")
      .then((r) => r.json())
      .then((cards: CardT[]) => {
        const c = makeCatalog(cards);
        setCat(c);
        let s = loadSave(localStorage.getItem(SAVE_KEY), c, rng);
        s = claimDaily(s, todayLocal());
        localStorage.setItem(SAVE_KEY, JSON.stringify(s));
        setSaveState(s);
      })
      .catch((e) => setError(String(e)));
  }, [rng]);

  // A new day while the app stays open: give the daily pack on the next interaction.
  useEffect(() => {
    if (!save) return;
    const t = setInterval(() => {
      const d = claimDaily(save, todayLocal());
      if (d !== save) setSave(d);
    }, 60_000);
    return () => clearInterval(t);
  });

  // Android back button: return to the home screen, exit only from home.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    const h = CapApp.addListener("backButton", () => {
      if (screenRef.current === "home") CapApp.exitApp();
      else goRef.current("home");
    });
    return () => {
      h.then((x) => x.remove());
    };
  }, []);

  const setSave = (s: Save) => {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    setSaveState(s);
  };

  if (error) return <div className="loading">Impossible de charger les cartes : {error}</div>;
  if (!cat || !save) return <div className="loading">Chargement des cartes…</div>;
  if (location.search.includes("preview")) return <Preview cat={cat} />;

  const go = (s: Screen) => goRef.current(s);
  return (
    <AppCtx.Provider value={{ cat, save, setSave, rng, go }}>
      <Stadium />
      <Stinger run={wipe.run} label={SCREEN_LABEL[wipe.to]} />
      <div className={`app screen-${screen}`}>
        <div className="screen" key={screen}>
        {screen === "home" && <Home />}
        {screen === "shop" && <Shop />}
        {screen === "open" && <PackOpening />}
        {screen === "collection" && <Collection />}
        {screen === "deck" && <Deck />}
        {screen === "duel" && <Match />}
        </div>
      </div>
      {!(save.rebalV2 && save.rebalV3) && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rebal-title">
          <div className="bubble panel">
            <h2 id="rebal-title">Mise à jour des cartes</h2>
            <p>Les notes viennent maintenant du palmarès réel de chaque athlète : titres, distinctions, bilans de combat, niveau actuel.</p>
            <p>Les stats suivent leur profil : poste, gabarit, âge, façon de gagner (KO, soumission…). Touche une carte pour voir « Pourquoi cette note ? ».</p>
            <p className="muted">Ta collection et tes packs sont conservés ; certaines cartes changent de rareté.</p>
            <button className="primary" onClick={() => setSave({ ...save, rebalV2: true, rebalV3: true })}>
              Compris
            </button>
          </div>
        </div>
      )}
    </AppCtx.Provider>
  );
}
