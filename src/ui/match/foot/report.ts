/** What is said of a football match once it is over: the outcome, the ratings, and what the best player did. */
import type { Card } from "../../../data/types";
import type { FootEvent, FootResult, MatchSetup } from "../../../match/sports/foot/types";
import type { Side } from "../../../match/engine";
import type { Mark } from "./Domination";

export interface PlayerLine {
  card: Card;
  rating: number;
  goals: number;
  /** Goals against his own side. */
  own: number;
  assists: number;
  shown: "jaune" | "rouge" | null;
  /** Came on during the match. */
  sub: boolean;
}
export interface Report {
  word: "Victoire" | "Match nul" | "Défaite";
  /** Home, then away. */
  teams: [PlayerLine[], PlayerLine[]];
  /** `did` is null when the figures have nothing to tell. */
  star: { card: Card; side: 0 | 1; rating: number; did: string | null };
}

const count = (n: number, one: string, many: string) => (n ? [`${n} ${n > 1 ? many : one}`] : []);

export function reportOf(day: { setup: Pick<MatchSetup, "home" | "away">; side: Side }, { score, ratings, events, motm }: FootResult): Report {
  const [us, them] = day.side === "home" ? score : [score[1], score[0]];
  const of = (i: 0 | 1): PlayerLine[] => {
    const side: Side = i ? "away" : "home";
    const { xi, bench } = i ? day.setup.away : day.setup.home;
    return [...xi, ...bench].flatMap((card, n) => {
      const rating = ratings[i][card.id];
      if (rating === undefined) return [];
      const goals = events.filter((e) => e.t === "goal" && e.side === side && e.kind !== "csc" && e.scorer === card.id).length;
      const own = events.filter((e) => e.t === "goal" && e.side !== side && e.kind === "csc" && e.scorer === card.id).length;
      const assists = events.filter((e) => e.t === "goal" && e.side === side && e.assist === card.id).length;
      const cards = events.flatMap((e) => (e.t === "card" && e.side === side && e.player === card.id ? [e.color] : []));
      return [{ card, rating, goals, own, assists, shown: cards.includes("rouge") ? "rouge" : cards[0] ?? null, sub: n >= xi.length }];
    });
  };
  const teams: Report["teams"] = [of(0), of(1)];
  const side = motm.side === "home" ? 0 : 1;
  const best = teams[side].find((l) => l.card.id === motm.id)!;
  // The shots a goalkeeper stopped, as far as the match told them.
  const stops = best.card.pos === "G" ? events.filter((e) => e.t === "chance" && e.side !== motm.side && e.outcome === "arret") : [];
  const spots = stops.filter((e) => e.t === "chance" && e.penalty).length;
  const did = [
    ...count(best.goals, "but", "buts"), ...count(best.assists, "passe décisive", "passes décisives"),
    ...count(spots, "penalty arrêté", "penalties arrêtés"), ...count(stops.length - spots, "arrêt", "arrêts"),
  ].join(", ");
  return {
    word: us > them ? "Victoire" : us < them ? "Défaite" : "Match nul",
    teams,
    star: { card: best.card, side, rating: best.rating, did: did || null },
  };
}

/** The whole match for the line of domination, when the player has not seen it all. */
export function courseOf(events: FootEvent[]): { quarters: number[]; marks: Mark[] } {
  return {
    quarters: events.flatMap((e) => (e.t === "phase" ? [e.momentum] : [])),
    marks: events.flatMap((e, i): Mark[] => {
      const kind = e.t === "goal" ? "but" : e.t === "card" && e.color === "rouge" ? "rouge" : null;
      return kind && "side" in e ? [{ key: `m${i}`, side: e.side === "home" ? 0 : 1, min: e.min, kind }] : [];
    }),
  };
}
