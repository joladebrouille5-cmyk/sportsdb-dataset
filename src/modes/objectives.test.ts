import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exportSave, importSave, migrate, newSave, type Save } from "../core/save";
import { makeRng } from "../core/rng";
import { indexCatalog } from "../data/catalog";
import type { RawCatalog } from "../data/types";
import { PACKS } from "../economy/packs";
import type { FootEvent, FootResult } from "../match/sports/foot/types";
import type { PlayedMatch } from "./finish";
import {
  applySignal, claim, labelOf, openPack, progressed, refreshObjectives, rewardsWaiting, settleObjectives,
  type Objective, type ObjectivesState,
} from "./objectives";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const crest = { shape: "rond", pattern: "uni", c1: "#c8102e", c2: "#f7f5f0", c3: "#f7f5f0", mono: "RA", stars: 0 } as const;
const french = cat.cards.find((c) => c.nation === "fr" && c.pos === "BU")!;
const spaniard = cat.cards.find((c) => c.nation === "es" && c.pos === "BU")!;
const club: Save = {
  ...newSave(5), club: { name: "Racing Albi", short: "ALB", crest, founded: 5 },
  owned: { [french.id]: { at: 1, seen: true }, [spaniard.id]: { at: 1, seen: true } },
};
const rng = () => makeRng(42);
/** A Wednesday, late in the evening. */
const wednesday = new Date(2027, 0, 6, 23, 30);
const days = (n: number) => new Date(2027, 0, 6 + n, 9);

const objective = (kind: Objective["kind"], target = 1, param: string | null = null, extra: Partial<Objective> = {}): Objective => ({
  id: `2027-01-06:${kind}`, kind, target, param, progress: 0, reward: { coins: 100, pack: null }, label: labelOf(kind, target, param),
  claimed: false, ...extra,
});
const state = (daily: Objective[], weekly: Objective[] = []): ObjectivesState => ({ day: "2027-01-06", week: "2027-W01", daily, weekly });

function match(score: [number, number], extra: Partial<PlayedMatch> = {}, events: FootEvent[] = []): PlayedMatch {
  return { round: 1, side: "home", tactic: "equilibre", chemistry: 30, result: { score, events } as FootResult, ...extra };
}
const goal = (side: "home" | "away", scorer: string, kind: "jeu" | "csc" = "jeu"): FootEvent =>
  ({ t: "goal", min: 10, side, scorer, assist: null, kind, text: "" });

describe("les objectifs du jour et de la semaine", () => {
  const first = refreshObjectives(null, wednesday, rng());

  it("en tire 3 pour le jour, tous différents, et 5 pour la semaine, dont un pack", () => {
    expect([first.day, first.week]).toEqual(["2027-01-06", "2027-W01"]);
    expect(first.daily).toHaveLength(3);
    expect(first.weekly).toHaveLength(5);
    expect(new Set(first.daily.map((o) => o.kind)).size).toBe(3);
    expect(new Set(first.weekly.map((o) => o.kind)).size).toBe(5);
    expect(first.weekly.some((o) => o.reward.pack !== null)).toBe(true);
    expect(new Set([...first.daily, ...first.weekly].map((o) => o.id)).size).toBe(8);
    for (const o of [...first.daily, ...first.weekly]) {
      expect(o.progress).toBe(0);
      expect(o.claimed).toBe(false);
      expect(o.label).toBe(labelOf(o.kind, o.target, o.param));
    }
  });

  it("rend le même état le même jour, et ne change rien à une date antérieure", () => {
    expect(refreshObjectives(first, new Date(2027, 0, 6, 0, 5), makeRng(7))).toBe(first);
    expect(refreshObjectives(first, days(-1), makeRng(7))).toBe(first);
    expect(refreshObjectives(first, days(-30), makeRng(7))).toBe(first);
  });

  it("remplace ceux du jour le lendemain, ceux de la semaine le lundi", () => {
    const thursday = refreshObjectives(first, days(1), rng());
    expect(thursday.day).toBe("2027-01-07");
    expect(thursday.daily.map((o) => o.id)).not.toEqual(first.daily.map((o) => o.id));
    expect(thursday.weekly).toBe(first.weekly);
    const monday = refreshObjectives(thursday, days(5), rng());
    expect(monday.week).toBe("2027-W02");
    expect(monday.weekly.map((o) => o.id)).not.toEqual(first.weekly.map((o) => o.id));
  });

  it("ne demande de marquer qu'avec une nation que le club peut aligner", () => {
    for (let seed = 0; seed < 60; seed++) {
      const st = refreshObjectives(null, wednesday, makeRng(seed), ["es"]);
      for (const o of [...st.daily, ...st.weekly]) if (o.kind === "buteur_nation") expect(o.param).toBe("es");
      const none = refreshObjectives(null, wednesday, makeRng(seed), []);
      expect([...none.daily, ...none.weekly].some((o) => o.kind === "buteur_nation")).toBe(false);
    }
  });

  it("ne demande un collectif que si les cartes du club peuvent l'atteindre", () => {
    const asks = (best: number) => {
      const found = { daily: false, weekly: false };
      for (let seed = 0; seed < 80; seed++) {
        const st = refreshObjectives(null, wednesday, makeRng(seed), ["es"], best);
        expect([st.daily.length, st.weekly.length]).toEqual([3, 5]);
        found.daily ||= st.daily.some((o) => o.kind === "collectif");
        found.weekly ||= st.weekly.some((o) => o.kind === "collectif");
      }
      return found;
    };
    expect(asks(24)).toEqual({ daily: false, weekly: false });
    expect(asks(29)).toEqual({ daily: true, weekly: false });
    expect(asks(30)).toEqual({ daily: true, weekly: true });
  });

  it("n'en demande pas à un club de deux joueurs", () => {
    for (let createdAt = 1; createdAt <= 40; createdAt++) {
      const st = settleObjectives({ ...club, createdAt }, cat, wednesday).objectives!;
      expect([...st.daily, ...st.weekly].some((o) => o.kind === "collectif")).toBe(false);
    }
  });

  it("écrit chaque libellé avec son pluriel et son accord", () => {
    expect(labelOf("gagner", 1, null)).toBe("Gagne un match");
    expect(labelOf("gagner", 2, null)).toBe("Gagne 2 matchs");
    expect(labelOf("buteur_nation", 1, "es")).toBe("Marque avec un Espagnol");
    expect(labelOf("buteur_nation", 5, "fr")).toBe("Marque 5 buts avec des Français");
    expect(labelOf("tactique", 1, "contre")).toBe("Gagne en contre-attaque");
    expect(labelOf("clean_sheet", 1, null)).toBe("Garde ta cage inviolée");
    expect(labelOf("clean_sheet", 3, null)).toBe("Garde ta cage inviolée 3 fois");
    expect(labelOf("ouvrir_pack", 1, null)).toBe("Ouvre un pack");
  });
});

describe("ce qui fait avancer un objectif", () => {
  const after = (o: Objective, m: PlayedMatch) => applySignal(state([o]), { t: "match", m }, cat).daily[0]!.progress;

  it("victoires, buts, écart, cage inviolée, collectif", () => {
    expect(after(objective("gagner", 2), match([2, 1]))).toBe(1);
    expect(after(objective("gagner", 2), match([1, 1]))).toBe(0);
    expect(after(objective("gagner"), match([0, 2], { side: "away" }))).toBe(1);
    expect(after(objective("marquer", 5), match([3, 1]))).toBe(3);
    expect(after(objective("marquer", 2), match([4, 0]))).toBe(2);
    expect(after(objective("ecart_2"), match([3, 1]))).toBe(1);
    expect(after(objective("ecart_2"), match([2, 1]))).toBe(0);
    expect(after(objective("clean_sheet"), match([0, 0]))).toBe(1);
    expect(after(objective("clean_sheet"), match([3, 1]))).toBe(0);
    expect(after(objective("collectif", 1, "25"), match([0, 1], { chemistry: 25 }))).toBe(1);
    expect(after(objective("collectif", 1, "25"), match([3, 0], { chemistry: 24 }))).toBe(0);
  });

  it("une tactique compte pour une victoire seulement, avec elle", () => {
    const o = objective("tactique", 1, "contre");
    expect(after(o, match([1, 0], { tactic: "contre" }))).toBe(1);
    expect(after(o, match([1, 0]))).toBe(0);
    expect(after(o, match([0, 0], { tactic: "contre" }))).toBe(0);
  });

  it("buteur_nation ne progresse qu'avec un but d'un joueur de la nation demandée, de son camp", () => {
    const o = objective("buteur_nation", 3, "fr");
    expect(after(o, match([1, 0], {}, [goal("home", french.id)]))).toBe(1);
    expect(after(o, match([2, 0], {}, [goal("home", spaniard.id), goal("home", french.id, "csc")]))).toBe(0);
    expect(after(o, match([0, 1], {}, [goal("away", french.id)]))).toBe(0);
  });

  it("ouvrir un pack compte, un match non, et rien ne bouge rend le même état", () => {
    const st = state([objective("ouvrir_pack", 1)]);
    expect(applySignal(st, { t: "pack", pack: "gratuit" }, cat).daily[0]!.progress).toBe(1);
    expect(applySignal(st, { t: "match", m: match([1, 0]) }, cat)).toBe(st);
  });
});

describe("toucher une récompense", () => {
  const done = objective("gagner", 1, null, { progress: 1, reward: { coins: 250, pack: null } });
  const save: Save = { ...club, objectives: state([done, objective("marquer", 3)]) };

  it("paie une fois, pas deux", () => {
    const once = claim(save, done.id, cat, 10);
    expect(once.coins).toBe(save.coins + 250);
    expect(once.objectives!.daily[0]!.claimed).toBe(true);
    expect(claim(once, done.id, cat, 11)).toBe(once);
  });

  it("ne paie ni un objectif en cours ni un inconnu", () => {
    expect(claim(save, "2027-01-06:marquer", cat, 10)).toBe(save);
    expect(claim(save, "rien", cat, 10)).toBe(save);
  });

  it("donne le pack, qui attend d'être ouvert", () => {
    const withPack = { ...club, objectives: state([], [objective("gagner", 1, null, { progress: 1, reward: { coins: 0, pack: "sport" } })]) };
    const next = claim(withPack, done.id, cat, 10);
    expect(next.pending.map((p) => [p.pack, p.cards.length])).toEqual([["sport", PACKS.sport.size]]);
    expect(next.coins).toBe(withPack.coins);
  });

  it("paie au changement de jour une récompense gagnée et pas touchée, une seule fois", () => {
    const next = settleObjectives(save, cat, days(1));
    expect(next.coins).toBe(save.coins + 250);
    expect(next.objectives!.day).toBe("2027-01-07");
    expect(settleObjectives(next, cat, days(1))).toBe(next);
    // The clock set back: nothing moves.
    expect(settleObjectives(next, cat, days(0))).toBe(next);
  });

  it("compte les récompenses qui attendent", () => {
    expect(rewardsWaiting(save.objectives)).toBe(1);
    expect(rewardsWaiting(claim(save, done.id, cat, 1).objectives)).toBe(0);
    expect(rewardsWaiting(null)).toBe(0);
  });

  it("n'en tire pas avant que le club ait des joueurs", () => {
    const fresh = newSave(5);
    expect(settleObjectives(fresh, cat, wednesday)).toBe(fresh);
  });
});

describe("un pack ouvert et les progrès d'un match", () => {
  const save: Save = {
    ...club, objectives: state([objective("ouvrir_pack", 1)]),
    pending: [{ id: "gratuit-1", pack: "gratuit", cards: [cat.cards[10]!.id], best: cat.cards[10]!.id, at: 3 }],
  };

  it("compte l'ouverture une seule fois", () => {
    const next = openPack(save, "gratuit-1", cat, wednesday);
    expect(next.objectives!.daily[0]!.progress).toBe(1);
    expect(next.pending).toEqual([]);
    expect(openPack(next, "gratuit-1", cat, wednesday)).toBe(next);
  });

  it("dit ce qui a avancé, et depuis où", () => {
    const before = state([objective("gagner", 2), objective("marquer", 3)]);
    const after = applySignal(before, { t: "match", m: match([1, 0]) }, cat);
    expect(progressed(before, after).map((p) => [p.objective.kind, p.from, p.objective.progress])).toEqual([
      ["gagner", 0, 1], ["marquer", 0, 1],
    ]);
    expect(progressed(after, after)).toEqual([]);
  });
});

describe("la sauvegarde", () => {
  const st = refreshObjectives(null, wednesday, rng());

  it("lit une ancienne sauvegarde sans objectifs ni mercato", () => {
    const { objectives: _o, mercato: _m, ...old } = newSave(5);
    expect(migrate(old)).toEqual(newSave(5));
  });

  it("garde les objectifs et réécrit un libellé abîmé", () => {
    const save = { ...club, objectives: st };
    expect(importSave(exportSave(save)).objectives).toEqual(st);
    const spoiled = { ...st, daily: st.daily.map((o) => ({ ...o, label: 3, progress: 999 })) };
    const repaired = migrate({ ...save, objectives: spoiled }).objectives!;
    expect(repaired.daily.map((o) => [o.label, o.progress])).toEqual(st.daily.map((o) => [o.label, o.target]));
  });

  it("tire de nouveau une liste qui n'est pas entière, sans toucher à l'autre", () => {
    const save = { ...club, coins: 77, objectives: st };
    for (const daily of [[], st.daily.slice(0, 2)]) {
      const read = migrate({ ...save, objectives: { ...st, daily } });
      expect([read.objectives!.weekly, read.coins]).toEqual([st.weekly, 77]);
      const settled = settleObjectives(read, cat, wednesday).objectives!;
      expect([settled.daily.length, settled.weekly]).toEqual([3, st.weekly]);
    }
    for (const weekly of [[], st.weekly.slice(0, 4)]) {
      const read = migrate({ ...save, objectives: { ...st, weekly } });
      expect(read.objectives!.daily).toEqual(st.daily);
      expect(settleObjectives(read, cat, wednesday).objectives!.weekly).toHaveLength(5);
    }
    expect(migrate({ ...save, objectives: { ...st, daily: [], weekly: [] } }).objectives).toBeNull();
  });

  it("repart de zéro pour des objectifs illisibles, sans perdre le reste", () => {
    for (const objectives of [7, { ...st, day: "hier" }, { ...st, daily: "x", weekly: [{ ...st.weekly[0], kind: "voler" }] }]) {
      const s = migrate({ ...club, coins: 77, objectives });
      expect([s.objectives, s.coins]).toEqual([null, 77]);
    }
  });
});
