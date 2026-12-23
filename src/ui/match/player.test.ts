import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeRng } from "../../core/rng";
import { indexCatalog } from "../../data/catalog";
import type { RawCatalog } from "../../data/types";
import type { DecisionEvent, MatchRunner } from "../../match/engine";
import { teamOfNote } from "../../match/sports/foot/balance";
import { FootMatch, simulateQuick } from "../../match/sports/foot/sim";
import type { FootEvent, MatchSetup } from "../../match/sports/foot/types";
import { matchClock, playMatch, type Clock, type MatchUi } from "./player";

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

describe("matchClock", () => {
  it("s’arrête et repart sans perdre le temps qui restait", async () => {
    let real = 1_000;
    const timers = new Map<number, { at: number; run: () => void }>();
    let ids = 0;
    const host = {
      now: () => real,
      set: (run: () => void, ms: number) => (timers.set(++ids, { at: real + ms, run }), ids),
      clear: (id: number) => void timers.delete(id),
    };
    const pass = async (ms: number) => {
      real += ms;
      for (const [id, t] of [...timers]) if (t.at <= real) (timers.delete(id), t.run());
      for (let i = 0; i < 5; i++) await Promise.resolve();
    };
    const clock = matchClock(host);
    let rung = false;
    void clock.wait(10_000).then(() => (rung = true));
    await pass(4_000);
    clock.pause();
    clock.pause();
    await pass(60_000);
    expect(rung).toBe(false);
    expect(clock.now()).toBe(4_000);
    clock.resume();
    await pass(5_900);
    expect(rung).toBe(false);
    await pass(100);
    expect(rung).toBe(true);
    expect(clock.now()).toBe(10_000);
  });
});
