import { lazy, type ComponentType } from "react";
import type { Screen } from "./nav";

/** Screen registry: each screen task registers its component here. A missing entry shows the fallback. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const SCREENS: Partial<Record<Screen["id"], ComponentType<any>>> = {
  boot: lazy(() => import("../ui/screens/Boot").then((m) => ({ default: m.Boot }))),
  onboarding: lazy(() => import("../ui/screens/Onboarding").then((m) => ({ default: m.Onboarding }))),
  hub: lazy(() => import("../ui/screens/Hub").then((m) => ({ default: m.Hub }))),
  squad: lazy(() => import("../ui/screens/Squad").then((m) => ({ default: m.Squad }))),
  collection: lazy(() => import("../ui/screens/Collection").then((m) => ({ default: m.Collection }))),
  card: lazy(() => import("../ui/screens/CardDetail").then((m) => ({ default: m.CardDetail }))),
  store: lazy(() => import("../ui/screens/Store").then((m) => ({ default: m.Store }))),
  pack: lazy(() => import("../ui/screens/PackOpening").then((m) => ({ default: m.PackOpening }))),
  season: lazy(() => import("../ui/screens/Season").then((m) => ({ default: m.Season }))),
  seasonEnd: lazy(() => import("../ui/screens/SeasonEnd").then((m) => ({ default: m.SeasonEnd }))),
  prematch: lazy(() => import("../ui/screens/PreMatch").then((m) => ({ default: m.PreMatch }))),
  match: lazy(() => import("../ui/screens/Match").then((m) => ({ default: m.Match }))),
  objectives: lazy(() => import("../ui/screens/Objectives").then((m) => ({ default: m.Objectives }))),
  settings: lazy(() => import("../ui/screens/Settings").then((m) => ({ default: m.Settings }))),
  credits: lazy(() => import("../ui/screens/Credits").then((m) => ({ default: m.Credits }))),
  postmatch: lazy(() => import("../ui/screens/PostMatch").then((m) => ({ default: m.PostMatch }))),
  // The review screen of the visual system: development only (opened by ?kit), left out of the release build.
  ...(import.meta.env.DEV ? { kit: lazy(() => import("../ui/screens/Kit").then((m) => ({ default: m.Kit }))) } : {}),
};

/** French title shown in the title bar of a screen without a component yet. */
export const SCREEN_TITLES: Record<Screen["id"], string> = {
  boot: "Démarrage", onboarding: "Bienvenue", hub: "Accueil", squad: "Équipe", collection: "Collection",
  card: "Carte", store: "Boutique", pack: "Ouverture", season: "Saison", prematch: "Avant-match",
  match: "Match", postmatch: "Après-match", seasonEnd: "Fin de saison", objectives: "Objectifs",
  settings: "Réglages", credits: "Crédits", kit: "Kit",
};
