import type { ComponentType } from "react";
import type { Screen } from "./nav";

/** Screen registry: each screen task registers its component here. A missing entry shows the fallback. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const SCREENS: Partial<Record<Screen["id"], ComponentType<any>>> = {};

/** French title shown in the title bar of a screen without a component yet. */
export const SCREEN_TITLES: Record<Screen["id"], string> = {
  boot: "Démarrage", onboarding: "Bienvenue", hub: "Accueil", squad: "Équipe", collection: "Collection",
  card: "Carte", store: "Boutique", pack: "Ouverture", season: "Saison", prematch: "Avant-match",
  match: "Match", postmatch: "Après-match", seasonEnd: "Fin de saison", objectives: "Objectifs",
  settings: "Réglages", credits: "Crédits", kit: "Kit",
};
