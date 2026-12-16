import { useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { makeCatalog } from "../game/cards";
import { claimDaily, loadSave, todayLocal } from "../game/economy";
import { ensureMissions } from "../game/missions";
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
import { Career } from "./screens/Career";
import { Preview } from "./screens/Preview";
import { Stadium } from "./Stadium";
import { Stinger, STINGER_COVER_MS } from "./motion";
import { reducedMotion } from "./labels";
import { dismissTop } from "./a11y";

const SCREEN_LABEL: Record<Screen, string> = { home: "Accueil", shop: "Boutique", open: "Packs", collection: "Collection", deck: "Mon deck", duel: "Match", career: "Carrière" };

/** A new day: the free pack and today's missions. */
const daily = (s: Save) => ensureMissions(claimDaily(s, todayLocal()), todayLocal());

export function App() {
  const rng = useMemo(() => makeRng(), []);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [save, setSaveState] = useState<Save | null>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [error, setError] = useState("");
  /** The save could not be written (storage full or blocked): the game goes on, the player is told. */
  const [saveFailed, setSaveFailed] = useState(false);
  const [round, setRound] = useState<string | null>(null);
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
        let stored: string | null = null;
        try {
          stored = localStorage.getItem(SAVE_KEY);
        } catch {
          /* storage blocked: start from a fresh save */
        }
        const s = daily(loadSave(stored, c, rng));
        persist(s);
        setSaveState(s);
      })
      .catch((e) => setError(String(e)));
  }, [rng]);

  /** Writes the save; a full or blocked storage must not break the game. */
  const persist = (s: Save) => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(s));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  };
  const setSave = (s: Save) => {
    persist(s);
    setSaveState(s);
  };

  // A new day while the app stays open: give the daily pack on the next interaction.
  useEffect(() => {
    if (!save) return;
    const t = setInterval(() => {
      const d = daily(save);
      if (d !== save) setSave(d);
    }, 60_000);
    return () => clearInterval(t);
  }, [save]); // eslint-disable-line react-hooks/exhaustive-deps

  // Android back button and Escape: close what is open first (sheet, zoom, "leave the match?"), then return to the
  // home screen; exit only from home.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  useEffect(() => {
    const h = CapApp.addListener("backButton", () => {
      if (dismissTop()) return;
      if (screenRef.current === "home") CapApp.exitApp();
      else goRef.current("home");
    });
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissTop()) e.preventDefault();
    };
    window.addEventListener("keydown", esc);
    return () => {
      h.then((x) => x.remove());
      window.removeEventListener("keydown", esc);
    };
  }, []);

  if (error) return <div className="loading">Impossible de charger les cartes : {error}</div>;
  if (!cat || !save) return <div className="loading">Chargement des cartes…</div>;
  if (import.meta.env.DEV && location.search.includes("preview")) return <Preview cat={cat} />; // design sheet, dev only

  const go = (s: Screen) => goRef.current(s);
  const playRound = (id: string | null) => {
    setRound(id);
    if (id) go("duel");
  };
  return (
    <AppCtx.Provider value={{ cat, save, setSave, rng, go, round, playRound }}>
      <Stadium />
      <Stinger run={wipe.run} label={SCREEN_LABEL[wipe.to]} />
      {saveFailed && (
        <div className="save-warn" role="alert">
          Sauvegarde impossible : l'espace de stockage est plein ou bloqué. Ta progression risque d'être perdue.
        </div>
      )}
      <div className={`app screen-${screen}`}>
        <div className="screen" key={screen}>
        {screen === "home" && <Home />}
        {screen === "shop" && <Shop />}
        {screen === "open" && <PackOpening />}
        {screen === "collection" && <Collection />}
        {screen === "deck" && <Deck />}
        {screen === "duel" && <Match />}
        {screen === "career" && <Career />}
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
      {save.rebalV2 && save.rebalV3 && !save.newsV4 && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="news-title">
          <div className="bubble panel news">
            <h2 id="news-title">Nouvelle saison</h2>
            <ul className="news-list">
              <li className="n-career"><b>Carrière</b> 6 tournois à thème, des Bleus au Real Madrid. Chaque finale gagnée rapporte des packs.</li>
              <li className="n-missions"><b>Missions du jour</b> 3 défis par jour, payés en pièces ; les 3 réussis donnent un pack.</li>
              <li className="n-events"><b>Événements</b> Un par tour à partir du tour 2 : carton rouge, ola du public, temps additionnel…</li>
              <li className="n-links"><b>Duos et rivalités</b> Khabib et Makhachev ensemble : +3 chacun. Khabib face à McGregor : +5 pour celui qui répond.</li>
              <li className="n-places"><b>Les places comptent</b> Environ 6 par match : les grandes cartes valent enfin leur coût.</li>
            </ul>
            <button className="primary" onClick={() => setSave({ ...save, newsV4: true })}>
              C'est parti
            </button>
          </div>
        </div>
      )}
      {save.rebalV2 && save.rebalV3 && save.newsV4 && !save.newsV5 && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="news5-title">
          <div className="bubble panel news">
            <h2 id="news5-title">Les 3 stats comptent</h2>
            <ul className="news-list">
              <li className="n-stats"><b>Chaque terrain se joue sur une stat</b> Sur un terrain VIT, une carte joue avec sa Vitesse au lieu de sa note ; sur TEC, sa Technique ; sur PUI, sa Puissance. Les terrains « note », et ceux encore cachés, gardent la note.</li>
              <li className="n-board"><b>Visibles sur le plateau</b> Chaque carte posée et chaque carte en main affichent leurs 3 stats ; celle qui compte est en jaune.</li>
              <li className="n-place"><b>Place bien tes cartes</b> Un sprinteur brille sur un terrain VIT, un cogneur sur un terrain PUI. Touche une carte de ta main : sa puissance sur chaque terrain est calculée.</li>
            </ul>
            <button className="primary" onClick={() => setSave({ ...save, newsV5: true })}>
              Compris
            </button>
          </div>
        </div>
      )}
    </AppCtx.Provider>
  );
}
