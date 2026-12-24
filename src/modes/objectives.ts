/**
 * The objectives: three for the day, five for the week. What they ask, how a match or a pack moves them, and how their
 * rewards are paid. Pure functions: each returns what it was given when nothing changes.
 *
 * The date only ever moves them forward: an earlier date than the one they were drawn for changes nothing.
 */
import { reachableChemistry } from "../club/reach";
import { hashSeed, makeRng, type Rng } from "../core/rng";
import type { Save } from "../core/save";
import { dayKey, weekKey } from "../core/time";
import type { Catalog } from "../data/types";
import { givePack, packRng, revealPack, type PackId } from "../economy/packs";
import type { TacticId } from "../match/sports/foot/types";
import type { PlayedMatch } from "./finish";

export const OBJECTIVE_KINDS = [
  "gagner", "marquer", "tactique", "ouvrir_pack", "collectif", "clean_sheet", "buteur_nation", "ecart_2",
] as const;
export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number];

export interface Reward { coins: number; pack: PackId | null }
/** `param`: the nation, the tactic or the collectif asked for. */
export interface Objective {
  id: string; kind: ObjectiveKind; target: number; param: string | null; progress: number;
  reward: Reward; label: string; claimed: boolean;
}
export interface ObjectivesState { day: string; week: string; daily: Objective[]; weekly: Objective[] }
export type Signal = { t: "match"; m: PlayedMatch } | { t: "pack"; pack: PackId };

/** The nations a scorer may be asked from: those with many cards. */
export const SCORER_NATIONS: Record<string, { one: string; many: string }> = {
  fr: { one: "un Français", many: "des Français" },
  es: { one: "un Espagnol", many: "des Espagnols" },
  "gb-eng": { one: "un Anglais", many: "des Anglais" },
  it: { one: "un Italien", many: "des Italiens" },
  de: { one: "un Allemand", many: "des Allemands" },
  br: { one: "un Brésilien", many: "des Brésiliens" },
  ar: { one: "un Argentin", many: "des Argentins" },
  pt: { one: "un Portugais", many: "des Portugais" },
};
const TACTIC_WORDS: Record<TacticId, string> = {
  pressing: "avec le pressing haut", equilibre: "avec un jeu équilibré", contre: "en contre-attaque",
};

const times = (n: number) => (n > 1 ? ` ${n} fois` : "");

/** What an objective says, with its plural and its agreement. */
export function labelOf(kind: ObjectiveKind, target: number, param: string | null): string {
  switch (kind) {
    case "gagner":
      return target > 1 ? `Gagne ${target} matchs` : "Gagne un match";
    case "marquer":
      return target > 1 ? `Marque ${target} buts` : "Marque un but";
    case "tactique":
      return target > 1 ? `Gagne ${target} matchs ${TACTIC_WORDS[param as TacticId]}` : `Gagne ${TACTIC_WORDS[param as TacticId]}`;
    case "ouvrir_pack":
      return target > 1 ? `Ouvre ${target} packs` : "Ouvre un pack";
    case "collectif":
      return target > 1
        ? `Joue ${target} matchs avec un collectif d’au moins ${param}`
        : `Joue avec un collectif d’au moins ${param}`;
    case "clean_sheet":
      return `Garde ta cage inviolée${times(target)}`;
    case "buteur_nation": {
      const nation = SCORER_NATIONS[param!]!;
      return target > 1 ? `Marque ${target} buts avec ${nation.many}` : `Marque avec ${nation.one}`;
    }
    case "ecart_2":
      return target > 1 ? `Gagne ${target} fois avec 2 buts d’écart` : "Gagne avec 2 buts d’écart";
  }
}

/** One way of asking for a kind: its count, what it rewards, and for some a choice of `params`. */
interface Ask { target: number; coins: number; pack?: PackId; params?: readonly string[] }

const TACTICS_ASKED: readonly TacticId[] = ["pressing", "equilibre", "contre"];
/** The collectif asked for: a beginner who places players of the same league or country reaches the daily one. */
const DAILY_CHEMISTRY = ["25"];
const WEEKLY_CHEMISTRY = ["30"];

const DAILY: Record<ObjectiveKind, Ask[]> = {
  gagner: [{ target: 1, coins: 150 }, { target: 2, coins: 250 }],
  marquer: [{ target: 3, coins: 150 }, { target: 5, coins: 250 }],
  tactique: [{ target: 1, coins: 200, params: TACTICS_ASKED }],
  ouvrir_pack: [{ target: 1, coins: 100 }],
  collectif: [{ target: 1, coins: 200, params: DAILY_CHEMISTRY }],
  clean_sheet: [{ target: 1, coins: 250 }],
  buteur_nation: [{ target: 1, coins: 250, params: Object.keys(SCORER_NATIONS) }],
  ecart_2: [{ target: 1, coins: 200 }],
};

const WEEKLY: Record<ObjectiveKind, Ask> = {
  gagner: { target: 15, coins: 0, pack: "sport" },
  marquer: { target: 30, coins: 0, pack: "classique" },
  tactique: { target: 5, coins: 800, params: TACTICS_ASKED },
  ouvrir_pack: { target: 5, coins: 500 },
  collectif: { target: 5, coins: 600, params: WEEKLY_CHEMISTRY },
  clean_sheet: { target: 4, coins: 900 },
  buteur_nation: { target: 5, coins: 800, params: Object.keys(SCORER_NATIONS) },
  ecart_2: { target: 5, coins: 900 },
};

export const DAILY_COUNT = 3;
export const WEEKLY_COUNT = 5;
/** Every week asks for wins: its big reward, a pack, is there for all. */
const EVERY_WEEK: ObjectiveKind = "gagner";

function make(period: string, kind: ObjectiveKind, ask: Ask, rng: Rng, nations: readonly string[]): Objective {
  const params = kind === "buteur_nation" ? nations : ask.params;
  const param = params ? rng.pick(params) : null;
  return {
    id: `${period}:${kind}`, kind, target: ask.target, param, progress: 0,
    reward: { coins: ask.coins, pack: ask.pack ?? null }, label: labelOf(kind, ask.target, param), claimed: false,
  };
}

/**
 * The objectives of `now`: those given while neither the day nor the week has passed. What the club's cards cannot
 * reach is not asked: `nations` are those it can field a scorer of, `collectif` the best it can line up. By default,
 * all of them.
 */
export function refreshObjectives(
  st: ObjectivesState | null, now: Date, rng: Rng, nations: readonly string[] = Object.keys(SCORER_NATIONS),
  collectif = 100,
): ObjectivesState {
  const day = dayKey(now);
  const week = weekKey(now);
  const newDay = !st || day > st.day;
  const newWeek = !st || week > st.week;
  if (st && !newDay && !newWeek) return st;
  const asked = (chemistry: readonly string[]) => OBJECTIVE_KINDS.filter(
    (k) => (k !== "buteur_nation" || nations.length > 0) && (k !== "collectif" || collectif >= Number(chemistry[0])),
  );
  const drawDay = () => {
    const r = rng.fork(`jour:${day}`);
    return r.shuffle(asked(DAILY_CHEMISTRY)).slice(0, DAILY_COUNT).map((kind) => make(day, kind, r.pick(DAILY[kind]), r, nations));
  };
  const drawWeek = () => {
    const r = rng.fork(`semaine:${week}`);
    const others = r.shuffle(asked(WEEKLY_CHEMISTRY).filter((k) => k !== EVERY_WEEK)).slice(0, WEEKLY_COUNT - 1);
    return [EVERY_WEEK, ...others].map((kind) => make(week, kind, WEEKLY[kind], r, nations));
  };
  return {
    day: newDay ? day : st.day,
    week: newWeek ? week : st.week,
    daily: newDay ? drawDay() : st.daily,
    weekly: newWeek ? drawWeek() : st.weekly,
  };
}

/** How much a signal is worth to an objective. */
function gained(o: Objective, sig: Signal, cat: Catalog): number {
  if (sig.t === "pack") return o.kind === "ouvrir_pack" ? 1 : 0;
  const { result, side, tactic, chemistry } = sig.m;
  const mine = side === "home" ? 0 : 1;
  const [us, them] = [result.score[mine]!, result.score[1 - mine]!];
  const won = us > them;
  switch (o.kind) {
    case "gagner":
      return won ? 1 : 0;
    case "marquer":
      return us;
    case "tactique":
      return won && tactic === o.param ? 1 : 0;
    case "collectif":
      return chemistry >= Number(o.param) ? 1 : 0;
    case "clean_sheet":
      return them === 0 ? 1 : 0;
    case "ecart_2":
      return us - them >= 2 ? 1 : 0;
    case "buteur_nation":
      return result.events.filter(
        (e) => e.t === "goal" && e.side === side && e.kind !== "csc" && cat.byId.get(e.scorer)?.nation === o.param,
      ).length;
    case "ouvrir_pack":
      return 0;
  }
}

export function applySignal(st: ObjectivesState, sig: Signal, cat: Catalog): ObjectivesState {
  let moved = false;
  const advance = (list: Objective[]) => list.map((o) => {
    const progress = Math.min(o.target, o.progress + gained(o, sig, cat));
    if (progress === o.progress) return o;
    moved = true;
    return { ...o, progress };
  });
  const next = { ...st, daily: advance(st.daily), weekly: advance(st.weekly) };
  return moved ? next : st;
}

export const isDone = (o: Objective): boolean => o.progress >= o.target;
const waiting = (o: Objective): boolean => isDone(o) && !o.claimed;
const listed = (st: ObjectivesState): Objective[] => [...st.daily, ...st.weekly];

/** How many rewards are earned and not yet taken. */
export const rewardsWaiting = (st: ObjectivesState | null): number => (st ? listed(st).filter(waiting).length : 0);

/** The objectives that moved from `before` to `after`, and where each stood. */
export function progressed(before: ObjectivesState | null, after: ObjectivesState | null): { objective: Objective; from: number }[] {
  if (!after) return [];
  const stood = new Map((before ? listed(before) : []).map((o) => [o.id, o.progress]));
  return listed(after).flatMap((objective) => {
    const from = stood.get(objective.id) ?? 0;
    return objective.progress > from ? [{ objective, from }] : [];
  });
}

/** Pays a reward: the coins, and the pack, which waits to be opened. */
function pay(save: Save, { coins, pack }: Reward, cat: Catalog, now: number): Save {
  const paid = { ...save, coins: save.coins + coins };
  return pack ? givePack(paid, pack, packRng(paid), cat, now) : paid;
}

/** Takes the reward of a finished objective, once. */
export function claim(save: Save, objectiveId: string, cat: Catalog, now: number): Save {
  const st = save.objectives;
  const found = st && listed(st).find((o) => o.id === objectiveId);
  if (!st || !found || !waiting(found)) return save;
  const taken = (list: Objective[]) => list.map((o) => (o === found ? { ...o, claimed: true } : o));
  return pay({ ...save, objectives: { ...st, daily: taken(st.daily), weekly: taken(st.weekly) } }, found.reward, cat, now);
}

/** The nations, among those asked for, of an outfield player of the club. */
function fieldable(save: Save, cat: Catalog): string[] {
  const held = new Set<string>();
  for (const id of Object.keys(save.owned)) {
    const card = cat.byId.get(id);
    if (card && card.pos !== "G") held.add(card.nation);
  }
  return Object.keys(SCORER_NATIONS).filter((n) => held.has(n));
}

/** The best collectif the club's cards can be lined up to, looked for up to what is ever asked. */
function reachable(save: Save, cat: Catalog): number {
  const cards = Object.keys(save.owned).flatMap((id) => cat.byId.get(id) ?? []);
  return reachableChemistry(cards, save.squads.foot.formation, Number(WEEKLY_CHEMISTRY[0]));
}

/**
 * Brings the objectives of the save to `now`: new ones for a new day or week, and the rewards earned on those that leave,
 * paid. A club without players has none yet.
 */
export function settleObjectives(save: Save, cat: Catalog, now: Date): Save {
  if (!save.club || Object.keys(save.owned).length === 0) return save;
  const st = save.objectives;
  // Nothing to draw: the usual case, told before the collection is read through.
  if (st && dayKey(now) <= st.day && weekKey(now) <= st.week) return save;
  const rng = makeRng(hashSeed("objectifs", save.createdAt));
  const next = refreshObjectives(st, now, rng, fieldable(save, cat), reachable(save, cat));
  let settled = save;
  if (st) {
    const leaving = [...(next.daily === st.daily ? [] : st.daily), ...(next.weekly === st.weekly ? [] : st.weekly)];
    for (const o of leaving.filter(waiting)) settled = pay(settled, o.reward, cat, now.getTime());
  }
  return { ...settled, objectives: next };
}

/** Counts a signal in the objectives of its day. */
export function countSignal(save: Save, sig: Signal, cat: Catalog, now: Date): Save {
  const today = settleObjectives(save, cat, now);
  if (!today.objectives) return today;
  const objectives = applySignal(today.objectives, sig, cat);
  return objectives === today.objectives ? today : { ...today, objectives };
}

/** Reveals a pending pack and counts its opening. */
export function openPack(save: Save, pendingId: string, cat: Catalog, now: Date): Save {
  const pack = save.pending.find((p) => p.id === pendingId);
  if (!pack) return save;
  return countSignal(revealPack(save, pendingId, cat).save, { t: "pack", pack: pack.pack }, cat, now);
}
