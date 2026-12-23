/** What the band under the pitch says of an event of a football match: the words of its label, whose face, whose colour. */
import type { Card } from "../../../data/types";
import type { FootEvent } from "../../../match/sports/foot/types";
import type { Highlight } from "../Feed";
import type { Told } from "./script";

type Chance = Extract<FootEvent, { t: "chance" }>["outcome"];
const CHANCE: Record<Chance, string> = { arret: "Arrêt du gardien", poteau: "Poteau", a_cote: "À côté", contre: "Contré" };
/** The same in one word, for a missed penalty. */
export const MISSED: Record<Chance, string> = { arret: "ARRÊTÉ", poteau: "POTEAU", a_cote: "À CÔTÉ", contre: "CONTRÉ" };

/** Null for what is no highlight: the figures of a quarter. */
export function highlightOf(event: Told, cast: Map<string, Card>): Omit<Highlight, "key"> | null {
  if (event.t === "phase") return null;
  const side = "side" in event ? (event.side === "home" ? 0 : 1) : null;
  const about = { side, min: event.min, text: event.text, card: null, label: "" } as const;
  const of = (id: string) => cast.get(id) ?? null;
  switch (event.t) {
    case "goal":
      return {
        ...about, card: of(event.scorer), big: true,
        label: event.kind === "csc" ? "But contre son camp" : event.kind === "penalty" ? "But sur penalty" : "But",
        // The scorer of an own goal plays for the others.
        side: event.kind === "csc" ? (side === 0 ? 1 : 0) : side,
      };
    case "chance":
      return { ...about, card: of(event.player), label: event.penalty ? "Penalty manqué" : CHANCE[event.outcome] };
    case "card":
      return { ...about, card: of(event.player), label: event.color === "rouge" ? "Carton rouge" : "Carton jaune", shown: event.color };
    case "injury":
      return { ...about, card: of(event.player), label: "Blessure" };
    case "sub":
      return { ...about, card: of(event.in), label: "Changement", out: of(event.out) };
    case "plan":
      return { ...about, label: "Consigne" };
    case "whistle":
      return { ...about, label: event.kind === "start" ? "Coup d’envoi" : event.kind === "half" ? "Mi-temps" : "Coup de sifflet final" };
  }
}
