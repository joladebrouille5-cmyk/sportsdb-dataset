import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { indexCatalog } from "../../../data/catalog";
import type { RawCatalog } from "../../../data/types";
import { teamOfNote } from "../../../match/sports/foot/balance";
import { FootMatch } from "../../../match/sports/foot/sim";
import type { FootEvent, MatchSetup } from "../../../match/sports/foot/types";
import { interval, WAIT } from "../holds";
import { PHASE_MS, playMatch, type Clock, type MatchUi } from "../player";
import { Question } from "../question";
import { Director } from "./director";

const cat = indexCatalog(JSON.parse(readFileSync("public/data/foot.json", "utf8")) as RawCatalog);
const PICTURE = 1000 / 60;

/** The seconds from kick-off to the final whistle, at ×1, as the screen plays them: picture after picture, on a time of its own. */
async function watch(seed: number, answerAfter: number): Promise<number> {
  const rng = makeRng(seed);
  const setup: MatchSetup = {
    seed, userSide: seed % 2 ? "home" : "away", tactics: ["equilibre", "contre"],
    home: teamOfNote(cat, 70 + (seed % 5), rng.fork("a"), "Colmar"), away: teamOfNote(cat, 70 + (seed % 7), rng.fork("b"), "Albi"),
  };
  let time = 0;
  const waits = new Set<{ at: number; done: () => void }>();
  const clock: Clock = { now: () => time, wait: (ms) => new Promise((done) => void waits.add({ at: time + ms, done })) };
  const us = setup.userSide;
  const director = new Director({
    lineups: [setup.home.xi.map((c) => c.id), setup.away.xi.map((c) => c.id)],
    formations: [setup.home.squad.formation, setup.away.squad.formation], rng: makeRng(seed).fork("image"), still: false,
  });
  director.onCue = (e) => {
    if (e.t === "goal") return WAIT[e.side === us ? "for" : "against"][1];
    if (e.t === "chance" && e.penalty) return WAIT.missed[1];
  };
  let from = 0;
  const ui: MatchUi<FootEvent> = {
    async onEvents(events, phaseMs) {
      const to = Math.max(events.at(-1)?.min ?? 0, Math.round(from + (phaseMs / PHASE_MS) * 15));
      const orders = { events, from, to, ms: phaseMs, speed: 1 as const };
      from = to;
      director.rate = 1;
      await director.play(orders);
      if (events.some((e) => e.t === "whistle" && e.kind === "half")) await interval(clock, () => false, () => {}, () => director.line());
    },
    onDecision(d, left) {
      director.rate = 0.1;
      const question = new Question(d, left);
      void clock.wait(answerAfter).then(() => question.choose(d.options[0]!.id));
      return question.answer;
    },
  };
  let over = false;
  void playMatch(new FootMatch(setup), ui, { speed: 1, clock }).done.then(() => (over = true));
  while (!over) {
    for (let i = 0; i < 12; i++) await Promise.resolve();
    if (over) break;
    time += PICTURE;
    director.step(PICTURE);
    for (const w of waits) if (w.at <= time) (waits.delete(w), w.done());
  }
  return time / 1000;
}

it("un match dure entre une et deux minutes à ×1, chaque décision prise en 4 s", async () => {
  const lengths: number[] = [];
  for (let seed = 1; seed <= 15; seed++) lengths.push(await watch(seed, 4_000));
  const median = lengths.sort((a, b) => a - b)[7]!;
  expect(lengths[0]).toBeGreaterThan(60);
  expect(median).toBeLessThan(120);
}, 60_000);
