import type { Card, Catalog, Level, Rarity, Save, Sport, UnopenedPack } from "./types";
import type { Rng } from "./rng";
import { shuffle } from "./rng";
import { autoDeck, completeDeck } from "./deck";
import { DECK_SIZE } from "./constants";

/**
 * Career: a path of themed tournaments, each of 3 rounds (quart, demi, finale) against a deck built from real cards
 * (a national team, a club, a promotion…). Beat a round to open the next; win a final to open the next tournament.
 * The first win of a round pays a coin bonus, the first win of a final pays the tournament's packs.
 */
export interface Theme {
  /** Cards of the opponent: filters on the real data (all of them must match). */
  sport?: Sport;
  team?: string[];
  nat?: string;
  /** Best rarity allowed in the deck. */
  maxRarity: Rarity;
  /** Pick the deck among this many random cards of the theme (an easy opponent is not the best possible deck). */
  sample?: number;
  /** Cards per cost for the deck (default: the app's curve); bosses play a heavier one. */
  curve?: Record<number, number>;
}

/** A final boss's curve: fewer cheap cards, more stars. */
export const BOSS_CURVE: Record<number, number> = { 2: 2, 3: 3, 4: 3, 5: 2, 6: 2 };

export interface Round {
  id: string;
  /** Opponent's name: "Les Bleus", "Real Madrid". */
  name: string;
  blurb: string;
  level: Level;
  theme: Theme;
  /** First-win bonus (coins). */
  coins: number;
}

export interface Tournament {
  id: string;
  name: string;
  /** For tables and chips. */
  short: string;
  blurb: string;
  sport?: Sport;
  rounds: Round[];
  prize: UnopenedPack[];
  prizeText: string;
}

export const ROUND_NAMES = ["Quart de finale", "Demi-finale", "Finale"];

const t = (id: string, name: string, short: string, blurb: string, sport: Sport | undefined, prize: UnopenedPack[], prizeText: string, rounds: Omit<Round, "id">[]): Tournament => ({
  id, name, short, blurb, sport, prize, prizeText, rounds: rounds.map((r, i) => ({ ...r, id: `${id}-${i + 1}` })),
});

export const CAREER: Tournament[] = [
  t("quartier", "Tournoi de quartier", "Quartier", "Premiers pas : des espoirs de tous les sports.", undefined,
    [{ kind: "standard" }, { kind: "standard" }], "2 Packs Standard", [
      { name: "Les espoirs", blurb: "Des Communes de tous les sports.", level: 0, theme: { maxRarity: 0, sample: 24 }, coins: 40 },
      { name: "Le club du coin", blurb: "Quelques Peu communs en renfort.", level: 0, theme: { maxRarity: 1, sample: 24 }, coins: 50 },
      { name: "Les vieux briscards", blurb: "Ils jouent mieux qu'ils n'en ont l'air.", level: 1, theme: { maxRarity: 1, sample: 30 }, coins: 60 },
    ]),
  t("nations", "Coupe des nations", "Nations", "Trois sélections, tous sports confondus : la nationalité fait la force.", "foot",
    [{ kind: "sport", sport: "foot" }, { kind: "standard" }], "Pack Sport Football + Pack Standard", [
      { name: "Les Bleus", blurb: "Les athlètes français, du foot à l'Octogone.", level: 1, theme: { nat: "France", maxRarity: 1, sample: 30 }, coins: 60 },
      { name: "La Seleção", blurb: "Le Brésil, sur la pelouse et dans la cage.", level: 1, theme: { nat: "Brazil", maxRarity: 2, sample: 36 }, coins: 70 },
      { name: "Albiceleste", blurb: "Les champions du monde 2022.", level: 1, theme: { nat: "Argentina", maxRarity: 3 }, coins: 90 },
    ]),
  t("combats", "Nuit des combats", "Combats", "Le ring et la cage : la puissance avant tout.", "mma",
    [{ kind: "sport", sport: "mma" }, { kind: "sport", sport: "catch" }], "Pack Sport MMA + Pack Sport Catch", [
      { name: "Main event UFC", blurb: "Les têtes d'affiche de l'UFC.", level: 1, theme: { sport: "mma", maxRarity: 2, sample: 50 }, coins: 80 },
      { name: "WrestleMania", blurb: "Les stars du catch.", level: 1, theme: { sport: "catch", maxRarity: 3, sample: 30 }, coins: 90 },
      { name: "UFC 229", blurb: "Les poids légers, de Khabib à McGregor.", level: 2, theme: { team: ["UFC Lightweight"], maxRarity: 4 }, coins: 120 },
    ]),
  t("nba", "Finales NBA", "NBA", "Trois franchises, complétées par des joueurs de la ligue.", "basket",
    [{ kind: "sport", sport: "basket" }, { kind: "sport", sport: "basket" }], "2 Packs Sport Basket", [
      { name: "Los Angeles Lakers", blurb: "Luka Dončić et les Lakers.", level: 2, theme: { sport: "basket", team: ["Los Angeles Lakers"], maxRarity: 4 }, coins: 100 },
      { name: "Golden State Warriors", blurb: "Curry et la dynastie des Warriors.", level: 2, theme: { sport: "basket", team: ["Golden State Warriors"], maxRarity: 4 }, coins: 120 },
      { name: "Boston Celtics", blurb: "Les champions 2024, menés par Tatum.", level: 1, theme: { sport: "basket", team: ["Boston Celtics"], maxRarity: 4 }, coins: 140 },
    ]),
  t("ldc", "Ligue des champions", "LDC", "Les géants d'Europe, avec leur bonus de club.", "foot",
    [{ kind: "elite" }], "Pack Élite", [
      { name: "Bayern Munich", blurb: "Kane, Kimmich, Musiala…", level: 2, theme: { team: ["Bayern Munich"], maxRarity: 4 }, coins: 140 },
      { name: "FC Barcelone", blurb: "Lamine Yamal, Pedri, Raphinha…", level: 2, theme: { team: ["Barcelona"], maxRarity: 4 }, coins: 160 },
      { name: "Real Madrid", blurb: "Mbappé, Vinícius, Bellingham : la finale ultime.", level: 2, theme: { team: ["Real Madrid"], maxRarity: 4 }, coins: 200 },
    ]),
  t("pantheon", "Panthéon", "Panthéon", "Les meilleurs de chaque sport, puis les meilleurs de tous.", undefined,
    [{ kind: "elite" }, { kind: "elite" }], "2 Packs Élite", [
      { name: "Dream Team", blurb: "Le meilleur du basket.", level: 2, theme: { sport: "basket", maxRarity: 4 }, coins: 200 },
      { name: "Ballons d'or", blurb: "Le meilleur du football.", level: 2, theme: { sport: "foot", maxRarity: 4 }, coins: 250 },
      { name: "Panthéon", blurb: "Les plus grands, tous sports confondus.", level: 2, theme: { maxRarity: 4, curve: BOSS_CURVE }, coins: 300 },
    ]),
];

export const ROUND_BY_ID = new Map(CAREER.flatMap((tr, ti) => tr.rounds.map((r, ri) => [r.id, { t: tr, ti, r, ri }] as const)));

const fits = (c: Card, th: Theme) =>
  c.rarity <= th.maxRarity && (!th.sport || c.sport === th.sport) && (!th.team || th.team.includes(c.team)) && (!th.nat || c.nat === th.nat);

/** The opponent's 12 cards for a round: the best deck of its theme (or of a random sample of it). */
export function opponentDeck(cat: Catalog, round: Round, rng: Rng): number[] {
  const th = round.theme;
  let pool = cat.cards.filter((c) => fits(c, th));
  if (th.sample) pool = shuffle(rng, pool).slice(0, th.sample);
  // the theme plays its own best 12; a team with fewer cards is completed by cards of its sport within the same
  // rarity, drawn at random, so "the Warriors" stay the Warriors
  const deck = autoDeck(pool, th.curve);
  if (deck.length >= DECK_SIZE) return deck;
  const extra = shuffle(rng, cat.cards.filter((c) => c.rarity <= th.maxRarity && (!th.sport || c.sport === th.sport) && !pool.includes(c)));
  // the cards already chosen are part of the list, so the completion counts them against the cost curve
  return completeDeck(deck, [...deck.map((id) => cat.byId.get(id)!), ...extra.slice(0, 24)], th.curve);
}

/** The opponent's star for the career screen: the best note of the theme. */
export function themeStar(cat: Catalog, round: Round): Card | undefined {
  return cat.cards.filter((c) => fits(c, round.theme)).reduce<Card | undefined>((a, c) => (!a || c.note > a.note ? c : a), undefined);
}

/** Rounds beaten at least once. */
export const beaten = (save: Save) => new Set(save.career ?? []);

/** A tournament is open once the previous one's final is beaten. */
export function isOpen(save: Save, ti: number): boolean {
  if (ti === 0) return true;
  const prev = CAREER[ti - 1];
  return beaten(save).has(prev.rounds[prev.rounds.length - 1].id);
}

/** A round can be played when its tournament is open and the round before it is beaten. */
export function canPlayRound(save: Save, id: string): boolean {
  const x = ROUND_BY_ID.get(id);
  if (!x || !isOpen(save, x.ti)) return false;
  return x.ri === 0 || beaten(save).has(x.t.rounds[x.ri - 1].id);
}

/** The next round to play (first one not beaten, in order), or null when the whole career is done. */
export function nextRound(save: Save): Round | null {
  const b = beaten(save);
  for (const tr of CAREER) for (const r of tr.rounds) if (!b.has(r.id)) return r;
  return null;
}

export interface RoundWin {
  save: Save;
  /** First-win coin bonus (0 on a replay). */
  coins: number;
  /** Tournament packs, on the first win of a final. */
  packs: UnopenedPack[];
  tournament?: Tournament;
}

/** Records a won round and pays the first-win rewards. */
export function winRound(save: Save, id: string): RoundWin {
  const x = ROUND_BY_ID.get(id);
  if (!x || beaten(save).has(id)) return { save, coins: 0, packs: [] };
  const final = x.ri === x.t.rounds.length - 1;
  const packs = final ? x.t.prize : [];
  return {
    save: { ...save, career: [...(save.career ?? []), id], coins: save.coins + x.r.coins, unopened: [...save.unopened, ...packs] },
    coins: x.r.coins,
    packs,
    tournament: final ? x.t : undefined,
  };
}
