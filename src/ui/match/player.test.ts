import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../core/rng";
import { indexCatalog } from "../../data/catalog";
import type { RawCatalog } from "../../data/types";
import type { DecisionEvent, MatchRunner } from "../../match/engine";
import { teamOfNote } from "../../match/sports/foot/balance";
import { FootMatch, simulateQuick } from "../../match/sports/foot/sim";
import type { FootEvent, MatchSetup } from "../../match/sports/foot/types";
import { HALF_MS, interval } from "./holds";
import { matchClock, playMatch, type Clock, type MatchUi } from "./player";
import { Question, ringAt } from "./question";

/** A clock whose waits end one after the other, as fast as the test can run: the time only exists in its `now`. */
function fakeClock(): Clock {
  let time = 0;
  const waits: { at: number; done: () => void }[] = [];
  let running = false;
  const run = async () => {
    running = true;
    for (;;) {
      // Everything that has to happen at this moment does before time moves on.
      for (let i = 0; i < 20; i++) await Promise.resolve();
      if (waits.length === 0) break;
      waits.sort((a, b) => a.at - b.at);
      const next = waits.shift()!;
      time = Math.max(time, next.at);
      next.done();
    }
    running = false;
  };
  return {
    now: () => time,
    wait: (ms) =>
      new Promise((done) => {
        waits.push({ at: time + ms, done });
        if (!running) void run();
      }),
  };
}

type Ev = { t: "goal" | "phase"; min: number } | DecisionEvent;
const question = (min: number): DecisionEvent => ({
  t: "decision", min, id: "q", title: "Question",
  options: [
    { id: "a", label: "A", effect: "a", neutral: false }, { id: "b", label: "B", effect: "b", neutral: true },
  ],
});

/** A match that gives these batches, and remembers what it was answered. */
function runnerOf(batches: Ev[][]): MatchRunner<Ev, string[]> {
  const answers: string[] = [];
  let i = 0;
  return {
    next: () => batches[i++] ?? [],
    decide: (id) => void answers.push(id),
    get done() {
      return i >= batches.length;
    },
    result: () => answers,
  };
}

/** A screen that is always ready, and answers nothing. */
const silent: MatchUi<Ev> = { onEvents: async () => {}, onDecision: () => new Promise(() => {}) };

describe("playMatch", () => {
  const phases = (n: number): Ev[][] => Array.from({ length: n }, (_, i) => [{ t: "phase", min: 15 * (i + 1) }]);

  it("une phase dure 12 s à ×1 et 6 s à ×2", async () => {
    for (const [speed, length] of [[1, 12_000], [2, 6_000]] as const) {
      const clock = fakeClock();
      const given: number[] = [];
      const ui: MatchUi<Ev> = { ...silent, onEvents: async (_, ms) => void given.push(ms) };
      await playMatch(runnerOf(phases(6)), ui, { speed, clock }).done;
      expect(given).toEqual(Array(6).fill(length));
      expect(clock.now()).toBe(6 * length);
    }
  });

  it("un lot arrêté par une décision dure sa part du quart d’heure, et le suivant le reste", async () => {
    const clock = fakeClock();
    const given: [string[], number][] = [];
    const ui: MatchUi<Ev> = {
      onEvents: async (e, ms) => void given.push([e.map((x) => x.t), ms]),
      onDecision: async () => "a",
    };
    const m = runnerOf([[{ t: "goal", min: 3 }, question(5)], [{ t: "phase", min: 15 }], [{ t: "phase", min: 34 }]]);
    expect(await playMatch(m, ui, { speed: 1, clock }).done).toEqual(["a"]);
    // The question is not one of the events; a quarter with stoppage time is still one quarter.
    expect(given).toEqual([[["goal"], 4_000], [["phase"], 8_000], [["phase"], 12_000]]);
  });

  it("attend l’écran quand il a besoin de plus de temps que la phase", async () => {
    const clock = fakeClock();
    const ui: MatchUi<Ev> = { ...silent, onEvents: () => clock.wait(15_000) };
    await playMatch(runnerOf(phases(1)), ui, { speed: 1, clock }).done;
    expect(clock.now()).toBe(15_000);
  });

  it("change de vitesse au milieu d’une phase", async () => {
    const clock = fakeClock();
    const play = playMatch(runnerOf(phases(2)), silent, { speed: 1, clock });
    void clock.wait(6_000).then(() => play.setSpeed(2));
    await play.done;
    // Half a phase at full length, the other half twice as fast, then a whole fast one.
    expect(clock.now()).toBe(6_000 + 3_000 + 6_000);
  });

  it("sans réponse, une décision prend l’option neutre après 10 s, à toute vitesse", async () => {
    for (const speed of [1, 2] as const) {
      const clock = fakeClock();
      expect(await playMatch(runnerOf([[question(0)]]), silent, { speed, clock }).done).toEqual(["b"]);
      expect(clock.now()).toBe(10_000);
    }
  });

  it("une réponse est prise aussitôt ; une réponse vide vaut l’option neutre", async () => {
    const clock = fakeClock();
    const answers = ["a", null];
    const ui: MatchUi<Ev> = { ...silent, onDecision: async () => answers.shift()! };
    expect(await playMatch(runnerOf([[question(0)], [question(0)]]), ui, { speed: 1, clock }).done).toEqual(["a", "b"]);
    expect(clock.now()).toBe(0);
  });

  it("« Résultat direct » n’attend plus rien : ni la phase, ni la décision ouverte", async () => {
    for (const open of [question(0), { t: "phase", min: 15 } as Ev]) {
      const clock = fakeClock();
      const seen: string[] = [];
      const ui: MatchUi<Ev> = {
        onEvents: (e) => (seen.push(...e.map((x) => x.t)), new Promise(() => {})),
        onDecision: () => new Promise(() => {}),
      };
      const play = playMatch(runnerOf([[open], [question(20)], [{ t: "goal", min: 30 }]]), ui, { speed: 1, clock });
      await clock.wait(1_000);
      play.finishNow();
      expect(await play.done).toEqual(open.t === "decision" ? ["b", "b"] : ["b"]);
      expect(clock.now()).toBeLessThanOrEqual(1_000);
      expect(seen).not.toContain("goal");
    }
  });

  describe("sur un vrai match de foot", () => {
    const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
    const setupOf = (seed: number): MatchSetup => {
      const rng = makeRng(seed);
      return {
        seed, userSide: seed % 2 ? "home" : "away", tactics: ["pressing", "contre"],
        home: teamOfNote(cat, 72, rng.fork("a"), "Colmar"), away: teamOfNote(cat, 72, rng.fork("b"), "Albi"),
      };
    };
    const ui: MatchUi<FootEvent> = { onEvents: async () => {}, onDecision: () => new Promise(() => {}) };

    it("finishNow() sans aucune décision prise rend le score de simulateQuick", async () => {
      for (let seed = 1; seed <= 12; seed++) {
        const setup = setupOf(seed);
        const play = playMatch(new FootMatch(setup), ui, { speed: 1, clock: fakeClock() });
        play.finishNow();
        const { score, ratings, motm } = await play.done;
        const quick = simulateQuick(setup);
        expect({ score, ratings, motm }).toEqual({ score: quick.score, ratings: quick.ratings, motm: quick.motm });
      }
    });

    it("un match regardé jusqu’au bout sans répondre finit pareil, en 72 s et ses décisions", async () => {
      const setup = setupOf(5);
      const clock = fakeClock();
      let asked = 0;
      const counting: MatchUi<FootEvent> = { ...ui, onDecision: () => (asked++, new Promise(() => {})) };
      const result = await playMatch(new FootMatch(setup), counting, { speed: 1, clock }).done;
      expect(result.score).toEqual(simulateQuick(setup).score);
      expect(asked).toBeGreaterThanOrEqual(2);
      const playing = (clock.now() - asked * 10_000) / 1000;
      expect(playing).toBeGreaterThanOrEqual(72);
      expect(playing).toBeLessThanOrEqual(84);
    });
  });
});

describe("la réponse du joueur", () => {
  /** The option « a » pressed `at` ms after the question: what the sheet shows as taken, what the match plays, and when. */
  const press = async (at: number) => {
    const clock = fakeClock();
    let shown = "";
    let ring = { full: 1, second: 10 };
    const ui: MatchUi<Ev> = {
      ...silent,
      onDecision: (d, left) => {
        const question = new Question(d, left);
        void clock.wait(at).then(() => {
          ring = ringAt(left());
          shown = question.choose("a");
        });
        return question.answer;
      },
    };
    const [played] = await playMatch(runnerOf([[question(0)]]), ui, { speed: 1, clock }).done;
    const decided = clock.now();
    await clock.wait(1_000);
    return { shown, played, ring, decided };
  };

  it("à 9,8 s, l’option pressée est celle qui est jouée, aussitôt", async () => {
    expect(await press(9_800)).toMatchObject({ shown: "a", played: "a", decided: 9_800 });
  });

  it("ce qui est montré est toujours ce qui est joué ; tant que l’anneau n’est pas vide, le choix compte", async () => {
    for (let at = 9_000; at <= 10_400; at += 20) {
      const { shown, played, ring } = await press(at);
      expect(shown, `à ${at} ms`).toBe(played);
      if (ring.full > 0) expect(played, `à ${at} ms`).toBe("a");
      if (at >= 10_000) expect(played).toBe("b");
    }
  });

  it("la première réponse est la bonne", () => {
    const q = new Question(question(0), () => 5_000);
    expect(q.choose("a")).toBe("a");
    expect(q.choose("b")).toBe("a");
    expect(q.choose(null)).toBe("a");
  });

  it("l’anneau part plein, sur 10, et finit vide", () => {
    expect(ringAt(10_000)).toEqual({ full: 1, second: 10 });
    expect(ringAt(5_000).second).toBe(5);
    expect(ringAt(400)).toMatchObject({ second: 1 });
    expect(ringAt(0)).toEqual({ full: 0, second: 0 });
  });

  it("un match déjà rendu n’écoute plus : la feuille qui s’en va ne montre pas un choix perdu", async () => {
    const clock = fakeClock();
    let asked!: Question;
    const ui: MatchUi<Ev> = { ...silent, onDecision: (d, left) => (asked = new Question(d, left)).answer };
    const play = playMatch(runnerOf([[question(0)]]), ui, { speed: 1, clock });
    await Promise.resolve();
    play.finishNow();
    expect(await play.done).toEqual(["b"]);
    expect(asked.choose("a")).toBe("b");
  });
});

describe("le panneau de la mi-temps", () => {
  /** A match whose first batch ends on the half-time board; `press` is when « Résultat direct » is, if it is. */
  const half = async (press?: number) => {
    const clock = fakeClock();
    const log: [string, number][] = [];
    let over = false;
    const say = (what: string) => void log.push([what, clock.now()]);
    const ui: MatchUi<Ev> = {
      ...silent,
      onEvents: (e) => e[0]!.min === 45 ? interval(clock, () => over, () => say("mi-temps"), () => say("reprise")) : Promise.resolve(),
    };
    const play = playMatch(runnerOf([[{ t: "phase", min: 45 }], [{ t: "phase", min: 60 }]]), ui, { speed: 2, clock, phase: 1_000 });
    if (press !== undefined) void clock.wait(press).then(() => play.finishNow());
    await play.done.then(() => ((over = true), say("terminé")));
    await clock.wait(5_000);
    return log;
  };

  it("laisse la place à la reprise", async () => {
    expect(await half()).toEqual([["mi-temps", 0], ["reprise", HALF_MS], ["terminé", expect.any(Number)]]);
  });
  it("« Résultat direct » pendant le panneau : rien ne vient après « Terminé »", async () => {
    expect(await half(500)).toEqual([["mi-temps", 0], ["terminé", 500]]);
  });
  it("un match rendu avant la fin du lot ne montre pas la mi-temps", async () => {
    const shown: string[] = [];
    await interval(fakeClock(), () => true, () => shown.push("mi-temps"), () => shown.push("reprise"));
    expect(shown).toEqual([]);
  });
});

describe("matchClock", () => {
  /** The real time, moved by hand. */
  const hand = () => {
    let real = 1_000;
    const timers = new Map<number, { at: number; run: () => void }>();
    let ids = 0;
    const clock = matchClock({
      now: () => real,
      set: (run, ms) => (timers.set(++ids, { at: real + ms, run }), ids),
      clear: (id) => void timers.delete(id),
    });
    const pass = async (ms: number) => {
      real += ms;
      for (const [id, t] of [...timers]) if (t.at <= real) (timers.delete(id), t.run());
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    return { clock, pass };
  };

  it("s’arrête et repart sans perdre le temps qui restait", async () => {
    const { clock, pass } = hand();
    let rung = false;
    void clock.wait(10_000).then(() => (rung = true));
    await pass(4_000);
    clock.pause("hidden");
    clock.pause("hidden");
    await pass(60_000);
    expect(rung).toBe(false);
    expect(clock.now()).toBe(4_000);
    clock.resume("hidden");
    await pass(5_900);
    expect(rung).toBe(false);
    await pass(100);
    expect(rung).toBe(true);
    expect(clock.now()).toBe(10_000);
  });

  it("cachée pendant qu’une voix lit : la fin de la lecture ne la relance pas", async () => {
    const { clock, pass } = hand();
    let rung = false;
    void clock.wait(10_000).then(() => (rung = true));
    clock.pause("reading");
    await pass(1_000);
    clock.pause("hidden");
    await pass(3_000);
    clock.resume("reading");
    await pass(60_000);
    expect(rung).toBe(false);
    expect(clock.now()).toBe(0);
    clock.resume("hidden");
    await pass(10_000);
    expect(rung).toBe(true);
  });

  it("revenue à l’écran au milieu de la lecture : elle attend la fin de la voix", async () => {
    const { clock, pass } = hand();
    clock.pause("reading");
    clock.pause("hidden");
    await pass(2_000);
    clock.resume("hidden");
    await pass(5_000);
    expect(clock.now()).toBe(0);
    clock.resume("reading");
    await pass(700);
    expect(clock.now()).toBe(700);
    // Told once more that the voice is done: nothing moves.
    clock.resume("reading");
    expect(clock.now()).toBe(700);
  });
});
