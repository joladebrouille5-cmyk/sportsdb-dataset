import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { Card, FootPos, RawCatalog } from "../../../data/types";
import { teamOfNote } from "./balance";
import { LINES } from "./lines";
import { FootMatch } from "./sim";
import { Commentary, type Line, type Moment, type TextCtx, type TextKind } from "./text";
import type { FootEvent, MatchSetup, TeamSheet } from "./types";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const KINDS = Object.keys(LINES) as TextKind[];
const GOALS = KINDS.filter((k) => k.startsWith("but_"));

/** The clubs of the matches below: the names ask for an article, an elision, or neither. */
const NAMES = ["FC Omnisport", "US Saint-Malo", "Kendal Town", "Racing Albi", "Olympique Alès", "Stade Niortais"];
const taken = new Set<string>();
const clubs = NAMES.map((name, i) => {
  const team = teamOfNote(cat, 74 + i, makeRng(100 + i), name, taken);
  // Pairs from the same club, and defenders with nothing in common, are what some lines are about.
  return { ...team, xi: team.xi.map((c, slot) => (slot > 6 ? { ...c, club: "commun" } : c)) };
});

interface Told { event: FootEvent & { text: string }; kind: TextKind; ctx: TextCtx }
interface Game { setup: MatchSetup; told: Told[]; events: FootEvent[] }

/** Plays a match with every kind of answer, and notes the kind of line asked for each event. */
function play(seed: number, more: Partial<MatchSetup> = {}): Game {
  const home = clubs[seed % clubs.length]!;
  const away = clubs[(seed + 1 + (seed % (clubs.length - 1))) % clubs.length]!;
  const setup: MatchSetup = { seed, home, away, userSide: "home", tactics: [seed % 2 ? "contre" : "equilibre", "contre"], ...more };
  const asked: { kind: TextKind; ctx: TextCtx }[] = [];
  const line = Commentary.prototype.line;
  const spy = vi.spyOn(Commentary.prototype, "line").mockImplementation(function (this: Commentary, kind, ctx) {
    asked.push({ kind, ctx });
    return line.call(this, kind, ctx);
  });
  const match = new FootMatch(setup);
  let turn = seed;
  while (!match.done) {
    const last = match.next().at(-1);
    if (last?.t === "decision") match.decide(last.options[turn++ % 3]!.id);
  }
  spy.mockRestore();
  const { events } = match.result();
  const spoken = events.filter((e): e is Told["event"] => "text" in e);
  return { setup, events, told: spoken.map((event, i) => ({ event, ...asked[i]! })) };
}

const games = Array.from({ length: 1200 }, (_, seed) => play(seed));
const lines = games.flatMap((g) => g.told);
const short = (id: string) => cat.byId.get(id)!.short;

/** A line without its names, the way two sentences are recognised as the same one. */
function skeleton(text: string, { p, p2, gk, d1, d2, team, rival }: TextCtx): string {
  let bare = text;
  for (const name of [team, rival, p, p2, gk, d1, d2].filter((n) => n !== undefined).sort((a, b) => b.length - a.length)) {
    bare = bare.replaceAll(name, name === team || name === rival ? "◆" : "•");
  }
  return bare;
}

afterEach(() => vi.restoreAllMocks());

describe("les phrases", () => {
  it("assez de modèles : 12 par type de but, 8 pour les autres", () => {
    expect(GOALS.length).toBeGreaterThanOrEqual(8);
    for (const kind of KINDS) expect(LINES[kind].length, kind).toBeGreaterThanOrEqual(kind.startsWith("but_") ? 12 : 8);
    const texts = KINDS.flatMap((k) => LINES[k].map((l) => l.text));
    expect(new Set(texts).size).toBe(texts.length);
  });

  it("jamais un mot interdit, un seul point d'exclamation au plus", () => {
    for (const text of KINDS.flatMap((k) => LINES[k].map((l) => l.text))) {
      expect(text).not.toMatch(/félicitations|incroyable|magnifique|toute beauté|!!|\.\.|'/i);
      expect(text.split("!").length, text).toBeLessThanOrEqual(2);
      // The engine knows neither the hour nor the weather nor the competition.
      expect(text).not.toMatch(/ce soir|soirée|après-midi|pluie|soleil|trois points|championnat|la coupe\b/i);
    }
  });

  it("aucun accord avec le nom d'un club, ni article collé à un nom", () => {
    for (const text of KINDS.flatMap((k) => LINES[k].map((l) => l.text))) {
      expect(text).not.toMatch(/\{(team|rival)\}[^.,:;!?…]*? (est|a été|sont|reste|semble|paraît) \p{L}+(é|és|ée|ées|i|is|u|us|if|ifs)(?!\p{L})/u);
      expect(text).not.toMatch(/(?<!\p{L})((de|que|le|la|du) |[dlq]u?’)\{|(?<!\p{L})(à|au) \{(team|rival)\}/iu);
      // {geste} describes the player next to it.
      if (text.includes("{geste}")) expect(text, text).toMatch(/(\{(de )?p\}|Il )[^.!?…:]*, \{geste\}|\{geste\}, \{p\}/);
    }
  });
});

describe("Commentary", () => {
  it("une phrase entière, 90 caractères au plus, dans tous les matchs", () => {
    for (const { event, kind } of lines) {
      expect(event.text, kind).not.toMatch(/[{}]|undefined|null|NaN| {2}|\.\.|^\s|\s$/);
      expect(event.text.length, event.text).toBeLessThanOrEqual(90);
      expect(event.text, event.text).toMatch(/^(«\s)?[\p{Lu}\d]/u);
      expect(event.text, event.text).toMatch(/[.!?…]$/);
    }
  });

  it("tous les types sont dits", () => {
    const seen = new Set(lines.map((l) => l.kind));
    // A keeper sent off comes once in a thousand matches: see « collectif ».
    expect(KINDS.filter((k) => !seen.has(k) && k !== "remplacement_gardien")).toEqual([]);
  });

  it("jamais deux fois le même modèle dans un match", () => {
    for (const { told, setup } of games) {
      const seen = new Set<string>();
      for (const { event, ctx } of told) {
        const bare = skeleton(event.text, ctx);
        expect(seen.has(bare), `${setup.seed} ${event.text}`).toBe(false);
        seen.add(bare);
      }
    }
  });

  it("un type n'est repris qu'une fois épuisé", () => {
    for (const kind of ["arret", "jaune", "remplacement", "but_jeu"] as const) {
      const voice = new Commentary(makeRng(3));
      const ctx: TextCtx = { min: 30, p: "Odobert", p2: "Yamal", gk: "Hakimi", team: "FC Albi", rival: "US Lucca" };
      const free = LINES[kind].filter((l) => !l.when && !l.text.includes("{geste}")).length;
      const texts = Array.from({ length: free }, () => voice.line(kind, ctx));
      expect(new Set(texts).size, kind).toBe(free);
      expect(texts).toContain(voice.line(kind, ctx));
    }
  });

  it("deux phrases de suite ne commencent pas de la même façon", () => {
    for (const { told, setup } of games) {
      told.reduce((before, { event, ctx }) => {
        const start = skeleton(event.text, ctx).split(/[\s,.:!?…]/)[0]!;
        expect(start, `${setup.seed} ${event.min}' ${event.text}`).not.toBe(before);
        return start;
      }, "");
    }
  });

  it("élisions justes avec Odobert, Hakimi et Yamal, partout où un nom peut tomber", () => {
    const names = ["Odobert", "Hakimi", "Yamal"];
    for (const kind of KINDS) {
      names.forEach((p, i) => {
        const voice = new Commentary(makeRng(i));
        const [p2, gk] = [names[(i + 1) % 3]!, names[(i + 2) % 3]!];
        for (let k = 0; k < LINES[kind].length; k++) {
          const text = voice.line(kind, { min: 50, p, p2, gk, d1: p2, d2: gk, team: "AS Arles", rival: "FC Sète", score: "2-1", goal: "jeu" });
          expect(text).not.toMatch(/\b(de|que) Odobert|[dq]u?’(Hakimi|Yamal)|(?<!\p{L})(de|à) le (AS|FC)|l’FC/u);
        }
      });
    }
  });

  it("les plus longs noms du jeu tiennent aussi", () => {
    const [p, p2, gk, d1, d2] = [...new Set(cat.cards.map((c) => c.short))].sort((a, b) => b.length - a.length) as [string, string, string, string, string];
    for (const kind of KINDS) {
      const voice = new Commentary(makeRng(9));
      const ctx: TextCtx = { min: 50, p, p2, gk, d1, d2, team: "Olympique Saint-Nazaire", rival: "Racing Villefranche SM", score: "2-1", goal: "jeu" };
      const texts = Array.from({ length: 4 }, () => voice.line(kind, ctx));
      for (const text of texts) expect(text.length, text).toBeLessThanOrEqual(90);
      expect(new Set(texts).size, kind).toBeGreaterThanOrEqual(3);
    }
  });

  it("mêmes tirages, mêmes mots ; et les mots ne changent rien au match", () => {
    expect(play(7).events).toEqual(play(7).events);
    const wordless = (events: FootEvent[]) => events.map((e) => ({ ...e, text: "" }));
    const spoken = Array.from({ length: 40 }, (_, seed) => wordless(play(seed).events));
    vi.spyOn(Commentary.prototype, "say").mockReturnValue("");
    const mute = Array.from({ length: 40 }, (_, seed) => {
      const { setup } = games[seed]!;
      const match = new FootMatch(setup);
      let turn = seed;
      while (!match.done) {
        const last = match.next().at(-1);
        if (last?.t === "decision") match.decide(last.options[turn++ % 3]!.id);
      }
      return wordless(match.result().events);
    });
    expect(mute).toEqual(spoken);
  });
});

/** The match as the events tell it, kept here to check the words against it. */
interface Truth {
  us: number; them: number; goals: number; entered: number | null; onPitch: number; event: FootEvent & { text: string }; kind: TextKind;
  led: number; trailed: number; sinceTheirs: number; sinceOurs: number; before: string[]; pos: FootPos | undefined;
}
function truths({ setup, events, told }: Game): Truth[] {
  const score = { home: 0, away: 0 };
  const on = { home: 11, away: 11 };
  const last = { home: -99, away: -99 };
  const led = { home: 0, away: 0 };
  const goals = new Map<string, number>();
  const entered = new Map<string, number>();
  const past = new Map<string, string[]>();
  const kinds = new Map(told.map((t) => [t.event, t.kind]));
  return events.flatMap((e, i) => {
    if (!("text" in e)) return [];
    const side = "side" in e ? e.side : setup.userSide!;
    const other = side === "home" ? "away" : "home";
    const who = e.t === "goal" ? e.scorer : e.t === "sub" ? e.in : "player" in e ? e.player : "";
    const key = `${side} ${who}`;
    if (e.t === "goal") {
      score[side]++;
      if (e.kind !== "csc") goals.set(key, (goals.get(key) ?? 0) + 1);
    }
    const next = events[i + 1];
    const replaced = next?.t === "sub" && next.side === side || next?.t === "decision";
    if (e.t === "card" && e.color === "rouge") on[side]--;
    if (e.t === "injury" && !replaced) on[side]--;
    // The backup keeper takes the place of an outfield player: still ten.
    const truth: Truth = {
      us: score[side], them: score[other], goals: goals.get(key) ?? 0, entered: entered.get(key) ?? null, onPitch: on[side],
      event: e as Truth["event"], kind: kinds.get(e as Truth["event"])!, led: led[side], trailed: led[other],
      sinceOurs: e.min - last[side], sinceTheirs: e.min - last[other], before: past.get(key) ?? [],
      pos: cat.byId.get(who)?.pos,
    };
    if (e.t === "goal") last[side] = e.min;
    if (e.t === "sub") entered.set(key, e.min);
    if (e.t === "chance") past.set(key, [...(past.get(key) ?? []), e.penalty ? `penalty ${e.outcome}` : e.outcome]);
    led[side] = Math.max(led[side], score[side] - score[other]);
    led[other] = Math.max(led[other], score[other] - score[side]);
    return [truth];
  });
}

describe("vrai dans le match", () => {
  const told = games.flatMap(truths);
  const goal = (t: Truth) => t.event.t === "goal";
  /** What a phrase claims, and what must hold when it is said. */
  const claims: [RegExp, (t: Truth) => boolean][] = [
    [/ouvre (le score|la marque)|débloque/, (t) => goal(t) && t.us === 1 && t.them === 0],
    [/(?<!\p{L})(égalise|à égalité|à hauteur|tout à plat)/u, (t) => goal(t) && t.us === t.them],
    [/le break/, (t) => (goal(t) ? t.us - t.them === 2 : t.us - t.them === 1)],
    [/passe devant/, (t) => goal(t) && t.us === t.them + 1 && t.trailed > 0],
    [/reprend l’avantage|redonne l’avantage/, (t) => goal(t) && t.us === t.them + 1 && t.led > 0],
    [/plus qu’un but d’écart/i, (t) => goal(t) && t.us === t.them - 1],
    [/l’honneur/, (t) => goal(t) && t.us === 1 && t.them >= 3],
    [/doublé/i, (t) => goal(t) && t.goals === 2],
    [/triplé/i, (t) => goal(t) && t.goals === 3],
    [/quadruplé/i, (t) => goal(t) && t.goals === 4],
    [/temps additionnel|arrêts de jeu/, (t) => t.event.min > 90],
    [/dernières minutes/, (t) => t.event.min >= 78],
    [/avant la pause/, (t) => t.event.min >= 40 && t.event.min <= 45],
    [/dès la reprise|vient de reprendre/i, (t) => t.event.min > 45 && t.event.min <= 55],
    [/^À froid|marque d’entrée|commence à peine/, (t) => t.event.min <= 12],
    [/se réveille :/, (t) => t.event.min >= 10],
    [/(?<!\p{L})à dix(?! secondes)(?!\p{L})/iu, (t) => t.onPitch === 10],
    [/que neuf|à neuf/, (t) => t.onPitch === 9],
    [/le remplaçant|sort du banc|vient à peine d’entrer|entré en cours de match/i, (t) => t.entered !== null],
    [/contre son camp|propre but|propre gardien/, (t) => t.event.t === "goal" && t.event.kind === "csc"],
    [/coup de tête|de la tête|tête (croisée|piquée|plongeante|décroisée)/i, (t) => !goal(t) || (t.event.t === "goal" && t.event.kind === "tete")],
    [/vingt-cinq mètres|de loin|lointaine|trente mètres/, (t) => !goal(t) || (t.event.t === "goal" && t.event.kind === "loin")],
    [/en contre\b|du contre|contre éclair/, (t) => t.event.t !== "goal" || t.event.kind === "contre"],
    [/coup franc direct|le mur/i, (t) => t.event.t !== "goal" || (t.event.kind === "loin" && t.event.assist === null)],
    [/penalty/i, (t) => (t.event.t === "goal" ? t.event.kind === "penalty" || t.before.some((b) => b.startsWith("penalty")) : t.event.t === "chance" && t.event.penalty)],
    [/obtient enfin|s’invite à la fête|Il lui fallait ce but/, (t) => goal(t) && t.goals === 1],
    [/plus rien à perdre|plus le choix/, (t) => t.us < t.them && t.event.min >= 60],
    [/au tapis|dans la plaie/, (t) => t.us - t.them >= 2],
    [/un défenseur averti|^Même les défenseurs|(?<!^)montée\. La frappe/i, (t) => ["DC", "DD", "DG"].includes(t.pos!)],
    [/Quand un attaquant défend/, (t) => ["AD", "AG", "BU"].includes(t.pos!)],
    [/^Le latéral/, (t) => ["DD", "DG"].includes(t.pos!)],
    [/^Un défenseur central|tour de contrôle/, (t) => t.pos === "DC"],
    [/d’avant-centre/, (t) => t.pos === "BU"],
    [/^Un choix offensif|^Il faut marquer/, (t) => ["AD", "AG", "BU"].includes(t.pos!)],
    [/avait trouvé le poteau/, (t) => t.before.includes("poteau") || t.before.includes("penalty poteau")],
  ];

  it.each(claims.map(([claim, holds]) => [String(claim), claim, holds] as const))("%s", (_, claim, holds) => {
    for (const t of told) {
      if (!claim.test(t.event.text)) continue;
      expect(holds(t), `${t.event.min}' ${t.us}-${t.them} [${t.kind}] ${t.event.text}`).toBe(true);
    }
  });

  it("un score cité est celui du match, le plus grand chiffre d'abord", () => {
    let cited = 0;
    for (const t of told) {
      const score = /\b(\d+)-(\d+)\b/.exec(t.event.text);
      if (!score) continue;
      cited++;
      expect(score[0], t.event.text).toBe(`${Math.max(t.us, t.them)}-${Math.min(t.us, t.them)}`);
    }
    expect(cited).toBeGreaterThan(100);
  });

  it("la fin du match se dit du côté de l'utilisateur", () => {
    for (const { told, setup } of games) {
      const { kind, ctx } = told.at(-1)!;
      const goals = (side: string) => told.filter((t) => t.event.t === "goal" && t.event.side === side).length;
      const margin = goals("home") - goals("away");
      expect(kind).toBe(margin > 0 ? "fin_victoire" : margin < 0 ? "fin_defaite" : "fin_nul");
      expect(ctx.team).toBe(setup.home.name);
    }
  });

  it("entre ordinateurs, la fin se dit du côté du vainqueur", () => {
    for (let seed = 0; seed < 60; seed++) {
      const { told, setup } = play(seed, { userSide: null });
      const { kind, ctx } = told.at(-1)!;
      const goals = (side: string) => told.filter((t) => t.event.t === "goal" && t.event.side === side).length;
      expect(kind).toBe(goals("home") === goals("away") ? "fin_nul" : "fin_victoire");
      if (goals("away") > goals("home")) expect(ctx.team).toBe(setup.away.name);
    }
  });

  it("le passeur est nommé près d'une fois sur deux", () => {
    const served = told.filter((t) => t.event.t === "goal" && t.event.assist !== null);
    const named = served.filter((t) => t.event.t === "goal" && t.event.text.includes(short(t.event.assist!)));
    expect(named.length / served.length).toBeGreaterThan(0.4);
  });
});

describe("collectif", () => {
  const card = (id: string, pos: FootPos, club = id): Card => ({
    id, pid: id, sport: "foot", name: id, short: id, pos, note: 70, rarity: 1, stats: [70, 70, 70], nation: "fr",
    club, league: "l", born: null, img: "", imgHi: null, facts: [],
  });
  const sheet = (name: string) => ({ ...clubs[0]!, name }) as TeamSheet;
  const moment: Moment = { min: 30, home: true, team: sheet("Nord"), rival: sheet("Sud"), score: [1, 0] };
  const goal = (more: Partial<Extract<Line, { type: "goal" }>> = {}): Line => ({
    type: "goal", scorer: card("Saka", "AD"), assist: card("Rodri", "MC"), kind: "jeu", sameClub: false, gap: null,
    keeper: card("Maignan", "G"), pos: "AD", ...more,
  });
  const gap = { pair: [card("Hernández", "DC"), card("Van Dijk", "DC")] as [Card, Card], central: true };
  const kindOf = (l: Line, seed: number) => {
    const spy = vi.spyOn(Commentary.prototype, "line");
    const text = new Commentary(makeRng(seed)).say(l, moment);
    const kind = spy.mock.calls[0]![0];
    spy.mockRestore();
    return { kind, text };
  };
  const share = (l: Line, kind: TextKind) =>
    Array.from({ length: 1000 }, (_, seed) => kindOf(l, seed)).filter((t) => t.kind === kind).length / 1000;

  it("un trou entre deux défenseurs sans lien : dit une fois sur deux, avec leurs noms", () => {
    const told = Array.from({ length: 1000 }, (_, seed) => kindOf(goal({ gap }), seed)).filter((t) => t.kind === "trou_defense");
    expect(told.length).toBeGreaterThan(450);
    expect(told.length).toBeLessThan(550);
    for (const { text } of told) expect(text).toMatch(/Hernández|Van Dijk/);
    expect(share(goal(), "trou_defense")).toBe(0);
  });

  it("une grosse occasion aussi, pas une frappe contrée", () => {
    const chance = (outcome: "arret" | "contre"): Line =>
      ({ type: "chance", player: card("Saka", "AD"), outcome, penalty: false, keeper: card("Maignan", "G"), gap, pos: "AD" });
    expect(share(chance("arret"), "trou_occasion")).toBeGreaterThan(0.45);
    expect(share(chance("contre"), "trou_occasion")).toBe(0);
  });

  it("la même carte des deux côtés : jamais « entre Koundé et Ndicka, il y a Koundé »", () => {
    const pair = [card("Saka", "DC"), card("Van Dijk", "DC")] as [Card, Card];
    expect(share(goal({ gap: { pair, central: true } }), "trou_defense")).toBe(0);
  });

  it("le gardien remplaçant entre pour un joueur de champ, un joueur de champ enfile les gants", () => {
    const sub = (on: Card, off: Card): Line => ({ type: "sub", in: on, out: off });
    expect(kindOf(sub(card("Lunin", "G"), card("Saka", "AD")), 1).kind).toBe("remplacement_gardien");
    expect(kindOf(sub(card("Lunin", "G"), card("Maignan", "G")), 1).kind).toBe("remplacement");
    // The keeper is hurt, and the bench has no other.
    const texts = Array.from({ length: 40 }, (_, seed) => {
      const voice = new Commentary(makeRng(seed));
      voice.say({ type: "injury", player: card("Maignan", "G"), replaced: true }, moment);
      return voice.say(sub(card("Saka", "AD"), card("Maignan", "G")), moment);
    });
    expect(texts).toContain("Pas de gardien sur le banc. Saka enfile les gants à la place de Maignan.");
  });

  it("buteur et passeur du même club : leur entente est racontée, jamais sinon", () => {
    expect(share(goal({ sameClub: true }), "but_lien_club")).toBeGreaterThan(0.6);
    expect(share(goal(), "but_lien_club")).toBe(0);
  });
});
