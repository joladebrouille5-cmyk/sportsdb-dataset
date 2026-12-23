/**
 * The voice of a match. The engine says what happened, with all a commentator needs (`Line`, `Moment`); `Commentary`
 * remembers what it has told, sees what the event means, and finds the words in `lines.ts`.
 *
 * In a match, a sentence never comes twice, two in a row never start alike, and an image already used is left aside as
 * long as there is another.
 */
import type { Rng } from "../../../core/rng";
import type { Card, FootPos } from "../../../data/types";
import { RANK } from "./decisions";
import { ROLE, type Gap } from "./forces";
import { clubForms, de, que } from "./french";
import { GESTURES, LINES, type Entry, type Facts, type TextKind } from "./lines";
import type { GoalKind, Mode, TacticId, TeamSheet } from "./types";

export type { TextKind } from "./lines";

/** What every line comes with: the minute, the team it is told from, the other one, and the score (home, away) after it. */
export interface Moment { min: number; home: boolean; team: TeamSheet; rival: TeamSheet; score: [number, number] }
/** `pos` is the place a player holds, which may not be that of the card. */
export type Line =
  | {
    type: "goal"; scorer: Card; assist: Card | null; kind: GoalKind; pos: FootPos; keeper: Card | null;
    /** Scorer and passer play for the same club. */
    sameClub: boolean;
    gap: Gap | null;
  }
  | {
    type: "chance"; player: Card; outcome: "arret" | "poteau" | "a_cote" | "contre"; penalty: boolean; pos: FootPos;
    keeper: Card | null; gap: Gap | null;
  }
  | { type: "card"; player: Card; color: "jaune" | "rouge"; second: boolean; pos: FootPos }
  /** `replaced`: someone can come on. */
  | { type: "injury"; player: Card; replaced: boolean }
  | { type: "sub"; out: Card; in: Card }
  /** `turned`: the tactic has just changed, whatever the mode. */
  | { type: "plan"; mode: Mode; tactic: TacticId; turned: boolean }
  | { type: "whistle"; kind: "start" | "half" | "end" };

/** What a sentence can name. A sentence is only drawn when it finds all it names, and its condition needs `facts`. */
export interface TextCtx {
  min: number;
  p?: string; p2?: string; gk?: string; d1?: string; d2?: string;
  team?: string; rival?: string; score?: string;
  goal?: GoalKind;
  facts?: Facts;
}

// --- The sentences, ready to fill ---

/** Two rows on a phone 360 px wide. */
const MAX_LENGTH = 90;
/** How much each image already heard costs. */
const ECHO = 0.45;
/** Two shouts in a row. */
const LOUD = 0.5;
/** A goal is also the passer's: how much more a line that names them weighs. */
const PASSER = 2.5;

/** The names of a line, and how its goal was scored. */
type Names = TextCtx & { geste?: string };
/** `form`: the word the name comes with, « de », « que », « à » or none. `start`: a capital, whatever the name. */
interface Slot { name: Exclude<keyof Names, "min" | "goal" | "facts">; form: string; start: boolean }
interface Template {
  parts: (string | Slot)[];
  slots: Slot[];
  entry: Entry;
  /** What it starts with, when a name comes early: « Frappe de … » and « Centre de … » are the same start. */
  start: string | null;
  /** What one remembers of it. */
  images: string[];
  loud: boolean;
  passer: boolean;
}

/** Words that say nothing by themselves. */
const PLAIN = new Set((
  "avec sans pour dans mais plus tout tous même cette c’est était avait encore comme leur leurs elle ils aux des les " +
  "une son ses sur qui que quel quelle bien très trop deux trois fait faut peut reste être deux entre après avant vers"
).split(" "));
const WORD = /\p{L}{4,}/gu;
const SLOT = /\{(?:(de|que|à) )?(p2|p|gk|d1|d2|team|rival|score|geste)\}/g;

const spaced = (text: string) => text.replace(/ ([!?:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

function startOf(text: string): string | null {
  const slot = /^\{(\w+)\}/.exec(text)?.[1];
  if (slot) return ["team", "rival"].includes(slot) ? "club" : ["score", "geste"].includes(slot) ? slot : "joueur";
  if (text.startsWith("«")) return "citation";
  return /^([^\s,.…:!?]+ ){1,3}\{de (p|p2|gk)\}/.test(text) ? "geste de joueur" : null;
}
const firstWord = (text: string): string => /[\p{L}\d]+/u.exec(text)![0].toLowerCase();

const images = (text: string): string[] =>
  [...new Set(text.replace(SLOT, " ").toLowerCase().match(WORD) ?? [])].filter((w) => !PLAIN.has(w));

function compile(entry: Entry): Template {
  const text = spaced(entry.text);
  const parts: (string | Slot)[] = [];
  let from = 0;
  for (const match of text.matchAll(SLOT)) {
    const before = text.slice(from, match.index);
    if (before) parts.push(before);
    parts.push({ name: match[2] as Slot["name"], form: match[1] ?? "", start: /(^|[.!?] )$/.test(text.slice(0, match.index)) });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return {
    parts, entry, start: startOf(entry.text), loud: text.includes("!"), passer: text.includes("p2}"),
    slots: parts.filter((p) => typeof p !== "string"),
    images: [...images(entry.text), ...(text.includes("{geste}") ? ["{geste}"] : [])],
  };
}

const compiled = (entries: readonly Entry[]) => entries.map(compile);
const TEMPLATES = Object.fromEntries(Object.entries(LINES).map(([kind, entries]) => [kind, compiled(entries)])) as Record<TextKind, Template[]>;
const HOW = Object.fromEntries(
  Object.entries(GESTURES).map(([kind, texts]) => [kind, compiled(texts.map((text) => ({ text })))]),
) as Record<keyof typeof GESTURES, Template[]>;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function word(names: Names, { name, form, start }: Slot): string {
  const value = names[name]!;
  let text = form === "de" ? de(value) : form === "que" ? que(value) : value;
  if (name === "team" || name === "rival") {
    const club = clubForms(value);
    text = form === "de" ? club.de : form === "à" ? club.a : club.name;
  }
  return start ? capital(text) : text;
}

const fill = (t: Template, names: Names): string =>
  // « Cásseres Jr. » closes a sentence by itself.
  t.parts.map((part) => (typeof part === "string" ? part : word(names, part))).join("").replace("..", ".");

// --- What the match has been so far, as told ---

interface PlayerPast {
  goals: number; lastGoal: number; tries: number; posts: number; wides: number; missedPenalty: boolean;
  /** By keeper. */
  stopped: Map<string, number>;
  /** Goals, by keeper beaten; goals let in. */
  beat: Map<string, number>; conceded: number;
  saves: number; booked: boolean; entered: number; chosen: boolean;
}
interface TeamPast {
  lastGoal: number; led: number;
  /** The largest deficit since the score was last level. */
  deficit: number;
  missing: number;
  /** The minute the first of them went, and the goals conceded since. */
  wentShort: number; concededShort: number;
  mode: Mode;
}

const NEVER = -Infinity;
const GOAL_KINDS = { jeu: "but_jeu", tete: "but_tete", loin: "but_loin", contre: "but_contre", penalty: "but_penalty" } as const;
const STAR = 85;
/** Minutes under which a goal answers the one before. */
const ANSWER = 4;
/** Times a match comes back on the same two defenders. */
const GAP_TOLD = 2;

interface Told { template: Template; text: string }

/** Players and pairs are kept by side: the same card may play for both teams. */
const key = (side: number, card: Card) => `${side} ${card.id}`;
const pair = (side: number, a: Card, b: Card) => `${side} ${[a.id, b.id].sort().join(" ")}`;
const scoreOf = ([a, b]: [number, number]) => `${Math.max(a, b)}-${Math.min(a, b)}`;

/** This event leaves the team a player short. */
const gone = (l: Line) => (l.type === "card" && l.color === "rouge") || (l.type === "injury" && !l.replaced);

/** Who a sentence about this event can name. */
function namesOf(l: Line): Omit<TextCtx, "min"> {
  switch (l.type) {
    case "goal":
      return { p: l.scorer.short, p2: l.assist?.short, gk: l.keeper?.short, d1: l.gap?.pair[0].short, d2: l.gap?.pair[1].short, goal: l.kind };
    case "chance":
      return { p: l.player.short, gk: l.keeper?.short, d1: l.gap?.pair[0].short, d2: l.gap?.pair[1].short };
    case "card":
    case "injury":
      return { p: l.player.short };
    case "sub":
      return { p: l.in.short, p2: l.out.short };
    default:
      return {};
  }
}

export class Commentary {
  private readonly rng: Rng;
  private readonly said = new Map<Template, number>();
  private readonly heard = new Set<string>();
  private last: Told | null = null;

  private readonly players = new Map<string, PlayerPast>();
  private readonly teams: [TeamPast, TeamPast];
  /** Times two team-mates were told together: a passer and a scorer of the same club, two defenders and their gap. */
  private readonly pairs = new Map<string, number>();
  /** The minute the score last went from level to a lead, or back. */
  private turned = 0;
  private chances = 0;
  private cards = { count: 0, last: NEVER };
  private subs = { side: -1, min: -1, count: 0 };
  private readonly injured = new Set<string>();
  private half = NEVER;
  private before: Line["type"] | null = null;

  constructor(rng: Rng) {
    this.rng = rng;
    const fresh = (): TeamPast => ({ lastGoal: NEVER, led: 0, deficit: 0, missing: 0, wentShort: NEVER, concededShort: 0, mode: "normal" });
    this.teams = [fresh(), fresh()];
  }

  /** The words for an event of the match. Events are told in order: each one is remembered. */
  say(l: Line, m: Moment): string {
    const side = m.home ? 0 : 1;
    const facts = this.facts(l, m, side);
    const kind = this.kindOf(l, facts, side);
    const text = this.line(kind, { min: m.min, ...namesOf(l), team: m.team.name, rival: m.rival.name, score: scoreOf(m.score), facts });
    this.remember(l, m, side, kind);
    return text;
  }

  /** A sentence of this kind, one not yet said in the match while there is one. */
  line(kind: TextKind, ctx: TextCtx): string {
    const names: Names = { ...ctx };
    const known = (t: Template) => t.slots.every((s) => names[s.name] !== undefined);
    const gestures = ctx.goal && ctx.goal !== "csc" ? HOW[ctx.goal].filter(known) : [];
    const [gesture] = this.inOrder(gestures);
    if (gesture) names.geste = fill(gesture, names);

    const possible = TEMPLATES[kind].filter((t) => known(t) && (!t.entry.when || (ctx.facts !== undefined && t.entry.when(ctx.facts))));
    const told = this.draw(possible, names);
    if (!told) throw new Error(`aucune phrase possible : ${kind}`);
    this.hear(told.template);
    if (gesture && told.template.slots.some((s) => s.name === "geste")) this.hear(gesture);
    this.last = told;
    return told.text;
  }

  /**
   * The first sentence that fits on two rows and does not start like the one before. Rather start alike than say the
   * same sentence twice, and rather say it twice than run over.
   */
  private draw(possible: Template[], names: Names): Told | null {
    let alike: Told | null = null;
    let long: Told | null = null;
    for (const template of this.inOrder(possible)) {
      if (alike && this.times(template) > this.times(alike.template)) break;
      const told = { template, text: fill(template, names) };
      if (told.text.length > MAX_LENGTH) long = long && long.text.length <= told.text.length ? long : told;
      else if (this.startsLikeLast(told)) alike ??= told;
      else return told;
    }
    return alike ?? long;
  }

  private startsLikeLast({ template, text }: Told): boolean {
    if (!this.last) return false;
    const { start } = this.last.template;
    return (start !== null && template.start === start) || firstWord(text) === firstWord(this.last.text);
  }

  /** The sentences in the order they are tried: the least said first, and the heaviest of these more often. */
  private *inOrder(list: readonly Template[]): Generator<Template> {
    let rest = list.map((t) => ({ t, times: this.times(t), weight: this.weight(t) }));
    while (rest.length > 0) {
      const least = rest.reduce((min, { times }) => Math.min(min, times), Infinity);
      const drawn = this.rng.weighted(rest.filter(({ times }) => times === least), ({ weight }) => weight);
      yield drawn.t;
      rest = rest.filter((r) => r !== drawn);
    }
  }

  private times(t: Template): number {
    return this.said.get(t) ?? 0;
  }

  private weight(t: Template): number {
    const echoes = t.images.filter((w) => this.heard.has(w)).length;
    return (t.entry.weight ?? 1) * (t.passer ? PASSER : 1) * ECHO ** echoes * (t.loud && this.last?.template.loud ? LOUD : 1);
  }

  private hear(t: Template): void {
    this.said.set(t, this.times(t) + 1);
    for (const image of t.images) this.heard.add(image);
  }

  // --- What an event means ---

  private kindOf(l: Line, f: Facts, side: number): TextKind {
    switch (l.type) {
      case "goal":
        return this.goalKind(l, f, side);
      case "chance":
        if (l.penalty) return "penalty_manque";
        return l.outcome !== "contre" && this.tellsGap(l.gap, l.player, side) ? "trou_occasion" : l.outcome;
      case "card":
        return l.color === "jaune" ? "jaune" : l.second ? "second_jaune" : "rouge";
      case "injury":
        return "blessure";
      case "sub":
        if (this.injured.has(key(side, l.out))) return "remplacement_blessure";
        return l.in.pos === "G" && l.out.pos !== "G" ? "remplacement_gardien" : "remplacement";
      case "plan":
        if (l.turned && l.tactic !== "equilibre") return l.tactic === "contre" ? "plan_contre" : "plan_pressing";
        return `plan_${l.mode === "normal" || l.turned ? "normal" : l.mode}` as const;
      case "whistle":
        if (l.kind === "start") return "coup_envoi";
        if (l.kind === "half") return "mi_temps";
        return f.us > f.them ? "fin_victoire" : f.us < f.them ? "fin_defaite" : "fin_nul";
    }
  }

  /**
   * A goal is told by the way it was scored, or by one of the things it means: the rarer, the likelier. The link between
   * two players of a club, which the collectif rewards, comes first, once for each pair.
   */
  private goalKind(l: Extract<Line, { type: "goal" }>, f: Facts, side: number): TextKind {
    if (l.kind === "csc") return "but_csc";
    if (l.kind !== "penalty" && this.tellsGap(l.gap, l.scorer, side)) return "trou_defense";
    const lead = f.us - f.them;
    const late = f.min >= 80 ? 2 : 1;
    const met = l.assist !== null && this.pairs.has(pair(side, l.scorer, l.assist));
    const options: [TextKind, number][] = [
      [GOAL_KINDS[l.kind], 4],
      ["but_lien_club", !l.sameClub ? 0 : met ? 2 : 25],
      ["but_triple", f.goals >= 3 ? 30 : 0],
      ["but_double", f.goals === 2 ? 6 : 0],
      ["but_remplacant", f.sinceEntry === Infinity ? 0 : f.sinceEntry <= 10 ? 7 : 4],
      ["but_revanche", f.goals > 1 ? 0 : f.missedPenalty || f.posts > 0 ? 6 : f.tries > 0 ? 3 : 0],
      ["but_riposte", f.sinceTheirs <= ANSWER && f.sinceTheirs < f.sinceOurs ? 6 : 0],
      ["but_coup_sur_coup", f.sinceOurs <= ANSWER && f.sinceOurs < f.sinceTheirs ? 5 : 0],
      ["but_ouverture", lead === 1 && f.them === 0 ? 3 * late : 0],
      ["but_egalisation", lead === 0 ? 4 * late : 0],
      ["but_avantage", lead === 1 && f.them > 0 ? 4 * late : 0],
      ["but_break", lead === 2 ? 3 : 0],
      ["but_large", lead >= 3 ? 3 : 0],
      ["but_espoir", lead === -1 ? 3 * late : 0],
      ["but_honneur", lead <= -2 ? 3 : 0],
    ];
    return this.rng.weighted(options.filter(([, w]) => w > 0), ([, w]) => w)[0];
  }

  /**
   * Once in two, and not for ever on the same two defenders. Both teams may field the same card: « Entre Koundé et
   * Ndicka, il y a Koundé » would make no sense.
   */
  private tellsGap(gap: Gap | null, attacker: Card, side: number): boolean {
    return gap !== null && this.rng.chance(0.5) && !gap.pair.some((d) => d.short === attacker.short) &&
      (this.pairs.get(pair(1 - side, ...gap.pair)) ?? 0) < GAP_TOLD;
  }

  // --- Memory ---

  private player(side: number, card: Card): PlayerPast {
    const id = key(side, card);
    let past = this.players.get(id);
    if (!past) {
      past = {
        goals: 0, lastGoal: NEVER, tries: 0, posts: 0, wides: 0, missedPenalty: false, stopped: new Map(), beat: new Map(),
        conceded: 0, saves: 0, booked: false, entered: NEVER, chosen: false,
      };
      this.players.set(id, past);
    }
    return past;
  }

  private facts(l: Line, m: Moment, side: number): Facts {
    const [mine, theirs] = [this.teams[side]!, this.teams[1 - side]!];
    const own = l.type === "goal" && l.kind === "csc";
    const card = l.type === "goal" ? l.scorer : l.type === "sub" ? l.in : "player" in l ? l.player : null;
    const past = card && this.player(own ? 1 - side : side, card);
    const keeper = "keeper" in l && l.keeper ? l.keeper : null;
    const out = l.type === "sub" ? { card: l.out, past: this.player(side, l.out) } : null;
    const gap = "gap" in l ? l.gap : null;
    const place = "pos" in l ? l.pos : l.type === "sub" ? l.in.pos : null;
    return {
      min: m.min, home: m.home, us: m.score[side]!, them: m.score[1 - side]!,
      goal: l.type === "goal" ? l.kind : null, solo: l.type === "goal" && l.assist === null,
      outcome: l.type === "chance" ? l.outcome : null,
      pos: card && place && ROLE[place] === ROLE[card.pos] ? place : null, star: card !== null && card.note >= STAR,
      keeping: place === "G",
      led: mine.led, trailed: theirs.led, deficit: mine.deficit, missing: mine.missing + (gone(l) ? 1 : 0),
      shortFor: mine.missing > 0 ? m.min - mine.wentShort : 0, concededShort: mine.concededShort,
      sinceOurs: m.min - mine.lastGoal, sinceTheirs: m.min - theirs.lastGoal, turned: this.turned,
      afterGoal: this.before === "goal", chances: this.chances,
      goals: (past?.goals ?? 0) + (l.type === "goal" && !own ? 1 : 0),
      sinceOwn: m.min - (past?.lastGoal ?? NEVER), sinceEntry: m.min - (past?.entered ?? NEVER), chosen: past?.chosen ?? false,
      posts: past?.posts ?? 0, wides: past?.wides ?? 0, tries: past?.tries ?? 0, missedPenalty: past?.missedPenalty ?? false,
      stopped: (keeper && past?.stopped.get(keeper.id)) ?? 0,
      against: (keeper && past?.beat.get(keeper.id)) ?? 0,
      saves: keeper ? this.player(1 - side, keeper).saves : 0, conceded: keeper ? this.player(1 - side, keeper).conceded : 0,
      central: gap?.central ?? false, again: gap !== null && this.pairs.has(pair(1 - side, ...gap.pair)),
      cards: this.cards.count, sinceCard: m.min - this.cards.last,
      replaced: l.type === "injury" && l.replaced,
      shift: out && card ? RANK[card.pos] - RANK[out.card.pos] : 0,
      streak: this.subs.side === side && this.subs.min === m.min ? this.subs.count : 0,
      outGoals: out?.past.goals ?? 0, outBooked: out?.past.booked ?? false,
      gloves: out !== null && out.card.pos === "G" && card?.pos !== "G",
      from: mine.mode, resumed: this.half === m.min,
    };
  }

  private remember(l: Line, m: Moment, side: number, kind: TextKind): void {
    const [mine, theirs] = [this.teams[side]!, this.teams[1 - side]!];
    const count = (id: string) => this.pairs.set(id, (this.pairs.get(id) ?? 0) + 1);
    if ("gap" in l && l.gap && (kind === "trou_defense" || kind === "trou_occasion")) count(pair(1 - side, ...l.gap.pair));
    if (l.type !== "sub") this.subs.count = 0;
    this.before = l.type;
    if (gone(l) && mine.missing++ === 0) mine.wentShort = m.min;
    switch (l.type) {
      case "goal": {
        const lead = m.score[side]! - m.score[1 - side]!;
        if (lead === 0 || lead === 1) this.turned = m.min;
        mine.led = Math.max(mine.led, lead);
        theirs.led = Math.max(theirs.led, -lead);
        theirs.deficit = lead === 0 ? 0 : Math.max(theirs.deficit, lead);
        if (lead === 0) mine.deficit = 0;
        if (theirs.missing > 0) theirs.concededShort++;
        mine.lastGoal = m.min;
        if (l.keeper) this.player(1 - side, l.keeper).conceded++;
        if (l.kind === "csc") break;
        const scorer = this.player(side, l.scorer);
        scorer.goals++;
        scorer.lastGoal = m.min;
        if (l.keeper) scorer.beat.set(l.keeper.id, (scorer.beat.get(l.keeper.id) ?? 0) + 1);
        if (kind === "but_lien_club") count(pair(side, l.scorer, l.assist!));
        break;
      }
      case "chance": {
        const past = this.player(side, l.player);
        this.chances++;
        past.tries++;
        if (l.outcome === "poteau") past.posts++;
        if (l.outcome === "a_cote" && !l.penalty) past.wides++;
        if (l.penalty) past.missedPenalty = true;
        if (l.outcome === "arret" && l.keeper) {
          past.stopped.set(l.keeper.id, (past.stopped.get(l.keeper.id) ?? 0) + 1);
          this.player(1 - side, l.keeper).saves++;
        }
        break;
      }
      case "card":
        this.cards = { count: this.cards.count + 1, last: m.min };
        this.player(side, l.player).booked = true;
        break;
      case "injury":
        this.injured.add(key(side, l.player));
        break;
      case "sub":
        Object.assign(this.player(side, l.in), { entered: m.min, chosen: kind === "remplacement" });
        this.subs = { side, min: m.min, count: this.subs.side === side && this.subs.min === m.min ? this.subs.count + 1 : 1 };
        break;
      case "plan":
        mine.mode = l.mode;
        break;
      case "whistle":
        if (l.kind === "half") this.half = m.min;
    }
  }
}
