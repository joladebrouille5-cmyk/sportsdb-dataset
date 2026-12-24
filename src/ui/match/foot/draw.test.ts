import { describe, expect, it } from "vitest";
import { makeRng } from "../../../core/rng";
import { Director } from "./director";
import { drawMatch, type Paint, type Scene } from "./draw";
import { lens } from "./field";
import type { Told } from "./script";

const ids = (team: string) => Array.from({ length: 11 }, (_, i) => `${team}${i}`);
const strip = () => ({ width: 100, height: 20 }) as HTMLCanvasElement;
const [plain, but, shadow] = [strip(), strip(), strip()];

/** What the boards say, picture after picture, while a goal of `side` is celebrated. */
function boardsDuring(side: "home" | "away", { still }: { still: boolean }): Set<string> {
  const d = new Director({ lineups: [ids("h"), ids("a")], formations: ["4-3-3", "4-4-2"], rng: makeRng(7), still });
  d.onCue = () => 2_000;
  const goal: Told = { t: "goal", min: 7, side, scorer: side === "home" ? "h9" : "a9", assist: null, kind: "jeu", text: "But." };
  void d.play({ events: [goal], from: 0, to: 15, ms: 12_000, speed: 1 });

  const drawn: unknown[] = [];
  // A canvas that only remembers which strips it is given.
  const g = new Proxy({} as Record<string, unknown>, {
    get: (own, name: string) => own[name] ?? ((...args: unknown[]) => (name === "drawImage" && drawn.push(args[0]), { width: 10 })),
    set: (own, name: string, value) => ((own[name] = value), true),
  }) as unknown as CanvasRenderingContext2D;
  const scene: Scene = { strips: new Map(), names: new Map(), shadows: [shadow, shadow], boards: plain, goal: but, us: 0, still };
  const colours = { main: "#c8102e", trim: "#ffffff", ink: "#ffffff" };
  const paint = { ink: "#000", ivory: "#fff", display: "a", text: "b", sides: [colours, colours] } as unknown as Paint;

  const said = new Set<string>();
  for (let t = 0; t < 12_000; t += 1000 / 60) {
    d.step(1000 / 60);
    if (!d.joy) continue;
    drawn.length = 0;
    drawMatch(g, lens({ width: 412, height: 500, ...d.camera }), 412, d, scene, paint);
    said.add(drawn.includes(but) ? "BUT" : drawn.includes(plain) ? "clubs" : "rien");
  }
  return said;
}

describe("les panneaux du stade", () => {
  it("clignotent pour un but du club du joueur", () => {
    expect(boardsDuring("home", { still: false })).toEqual(new Set(["BUT", "clubs"]));
  });
  it("mouvement réduit : « BUT » reste affiché, sans clignoter", () => {
    expect(boardsDuring("home", { still: true })).toEqual(new Set(["BUT"]));
  });
  it("restent tels quels pour un but encaissé", () => {
    for (const still of [false, true]) expect(boardsDuring("away", { still })).toEqual(new Set(["clubs"]));
  });
});
