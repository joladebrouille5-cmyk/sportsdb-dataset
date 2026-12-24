import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { Director } from "./director";
import { LENGTH } from "./field";
import type { Lineups, Told } from "./script";

const ids = (team: string) => Array.from({ length: 11 }, (_, i) => `${team}${i}`);
const lineups = (): Lineups => [ids("h"), ids("a")];
const goal = (min: number, side: "home" | "away" = "home"): Told => ({
  t: "goal", min, side, scorer: side === "home" ? "h9" : "a9", assist: side === "home" ? "h7" : "a7", kind: "jeu", text: "But.",
});
const make = () => new Director({ lineups: lineups(), formations: ["4-3-3", "4-4-2"], rng: makeRng(7), still: false });

/** Runs the match 1/60 s after 1/60 s, for `ms`, or until `until`. */
function run(d: Director, ms: number, each?: () => void): void {
  for (let t = 0; t < ms; t += 1000 / 60) {
    d.step(1000 / 60);
    each?.();
  }
}

describe("Director", () => {
  it("raconte un but au moment où le ballon passe la ligne", () => {
    const d = make();
    const told: string[] = [];
    let line = 0;
    d.onCue = (e) => {
      told.push(e.t);
      if (e.t === "goal") line = d.ball.x;
    };
    d.play({ events: [goal(7)], from: 0, to: 15, ms: 12_000, speed: 1 });
    run(d, 11_000);
    expect(told).toEqual(["goal"]);
    expect(line).toBeGreaterThanOrEqual(LENGTH);
    expect(line).toBeLessThan(LENGTH + 3);
  });

  it("s’arrête sur un but le temps que l’on lui donne, puis remet le ballon au centre", () => {
    const d = make();
    let held = 0;
    d.onCut = () => held++;
    let over = false;
    void d.play({ events: [goal(7)], from: 0, to: 15, ms: 12_000, speed: 1 }).then(() => (over = true));
    let ms = 0;
    let told = 0;
    d.onCue = () => ((told = ms), 2_000);
    while (!held && ms < 20_000) (d.step(16), (ms += 16));
    // The time given counts from the moment told, the ball's way to the net included.
    expect(Math.abs(ms - told - 2_000)).toBeLessThan(40);
    // Everybody is back in his own half, and the ball on the spot.
    expect(d.ball.x).toBeCloseTo(LENGTH / 2);
    for (const f of d.figures) expect(f.who.side === 0 ? f.x <= LENGTH / 2 + 0.5 : f.x >= LENGTH / 2 - 0.5).toBe(true);
    expect(over).toBe(false);
  });

  it("annonce un penalty avant le tir, avec son tireur et la minute du but", () => {
    const d = make();
    const said: unknown[] = [];
    d.onSpot = (...of) => said.push(of);
    d.onCue = (e) => void said.push(e.t);
    d.play({ events: [{ ...goal(12, "away"), kind: "penalty", assist: null } as unknown as Told], from: 0, to: 15, ms: 12_000, speed: 1 });
    run(d, 11_000);
    expect(said).toEqual([[1, "a9", 12], "goal"]);
  });

  it("finit le lot au bout de son temps, deux fois plus vite à ×2, et continue de jouer après", async () => {
    for (const speed of [1, 2] as const) {
      const d = make();
      d.rate = speed;
      let over = 0;
      let ms = 0;
      const done = d.play({ events: [], from: 0, to: 15, ms: 12_000, speed }).then(() => (over = ms));
      run(d, 14_000 / speed, () => (ms += 1000 / 60));
      await done;
      expect(over).toBeGreaterThan(0);
      expect(d.over).toBe(true);
      const { x, y } = d.ball;
      run(d, 1_200);
      expect(Math.hypot(d.ball.x - x, d.ball.y - y)).toBeGreaterThan(0.2);
    }
  });

  it("personne ne traverse le terrain d’un coup, et celui qui touche le ballon y est", () => {
    const d = make();
    d.play({ events: [goal(9)], from: 0, to: 15, ms: 12_000, speed: 1 });
    let was = d.figures.map((f) => ({ x: f.x, y: f.y }));
    const late: number[] = [];
    run(d, 11_000, () => {
      d.figures.forEach((f, i) => expect(Math.hypot(f.x - was[i]!.x, f.y - was[i]!.y)).toBeLessThan(0.5));
      was = d.figures.map((f) => ({ x: f.x, y: f.y }));
      if (d.ball.held && d.ball.by) {
        const f = d.figures.find((g) => g.who.side === d.ball.by!.side && g.who.slot === d.ball.by!.slot)!;
        late.push(Math.hypot(f.x - d.ball.x, f.y - d.ball.y));
      }
    });
    late.sort((a, b) => a - b);
    // Within a stride or two nearly always.
    expect(late[Math.floor(late.length * 0.9)]).toBeLessThan(3.2);
  });

  it("un exclu sort, un remplaçant prend la place", () => {
    const d = make();
    d.play({
      events: [
        { t: "card", min: 3, side: "away", player: "a3", color: "rouge", text: "" },
        { t: "sub", min: 9, side: "home", out: "h5", in: "h12", text: "" },
      ],
      from: 0, to: 15, ms: 12_000, speed: 1,
    });
    run(d, 14_000);
    expect(d.figures.some((f) => f.id === "a3")).toBe(false);
    expect(d.figures.find((f) => f.id === "h12")?.who).toEqual({ side: 0, slot: 5 });
    expect(d.figures.length).toBe(21);
  });
});
