/**
 * Football formations: where each of the 11 slots stands, which slots are linked, and who can play there.
 * `x` and `y` are the centre of the player's mini-card in % of the pitch, `y = 0` at the opponent's goal,
 * so the right-hand side of the team is at high `x`. Two cards never overlap: 19 % apart in `x` or in `y`.
 */
import type { Card, FootPos } from "../data/types";

export type FormationId = "4-3-3" | "4-4-2" | "4-2-3-1" | "3-5-2" | "5-3-2";

export interface Slot { pos: FootPos; x: number; y: number; links: number[] }

type Spot = [pos: FootPos, x: number, y: number];

/** The links are written once, as « 0-2 »: they run both ways. */
function formation(spots: Spot[], links: string): Slot[] {
  const slots: Slot[] = spots.map(([pos, x, y]) => ({ pos, x, y, links: [] }));
  for (const link of links.trim().split(/\s+/)) {
    const [a, b] = link.split("-").map(Number) as [number, number];
    slots[a]!.links.push(b);
    slots[b]!.links.push(a);
  }
  return slots;
}

/** Index 0 is the goalkeeper; each line is listed from right to left. */
export const FORMATIONS: Record<FormationId, Slot[]> = {
  "4-3-3": formation(
    [
      ["G", 50, 91],
      ["DD", 86, 67], ["DC", 62, 71], ["DC", 38, 71], ["DG", 14, 67],
      ["MC", 74, 46], ["MDC", 50, 51], ["MC", 26, 46],
      ["AD", 82, 22], ["BU", 50, 14], ["AG", 18, 22],
    ],
    // Keeper and defence, defence and midfield, midfield, midfield and attack, attack.
    "0-2 0-3 1-2 2-3 3-4  1-5 2-6 3-6 4-7  5-6 6-7  5-8 5-9 7-9 7-10  8-9 9-10",
  ),
  "4-4-2": formation(
    [
      ["G", 50, 91],
      ["DD", 86, 67], ["DC", 62, 71], ["DC", 38, 71], ["DG", 14, 67],
      ["AD", 85, 43], ["MC", 62, 47], ["MC", 38, 47], ["AG", 15, 43],
      ["BU", 63, 17], ["BU", 37, 17],
    ],
    "0-2 0-3 1-2 2-3 3-4  1-5 2-6 3-7 4-8  5-6 6-7 7-8  5-9 6-9 7-10 8-10  9-10",
  ),
  "4-2-3-1": formation(
    [
      ["G", 50, 91],
      ["DD", 86, 67], ["DC", 62, 71], ["DC", 38, 71], ["DG", 14, 67],
      ["MDC", 65, 51], ["MDC", 35, 51],
      ["AD", 82, 31], ["MOC", 50, 31], ["AG", 18, 31],
      ["BU", 50, 11],
    ],
    "0-2 0-3 1-2 2-3 3-4  1-7 2-5 3-6 4-9  5-6 5-7 5-8 6-8 6-9  7-8 8-9  7-10 8-10 9-10",
  ),
  "3-5-2": formation(
    [
      ["G", 50, 91],
      ["DC", 75, 70], ["DC", 50, 72], ["DC", 25, 70],
      ["AD", 90, 42], ["MC", 70, 43], ["MDC", 50, 53], ["MC", 30, 43], ["AG", 10, 42],
      ["BU", 63, 17], ["BU", 37, 17],
    ],
    "0-1 0-2 0-3 1-2 2-3  1-4 1-5 2-6 3-7 3-8  4-5 5-6 6-7 7-8  4-9 5-9 7-10 8-10  9-10",
  ),
  "5-3-2": formation(
    [
      ["G", 50, 91],
      ["DD", 90, 62], ["DC", 70, 71], ["DC", 50, 72], ["DC", 30, 71], ["DG", 10, 62],
      ["MC", 73, 43], ["MDC", 50, 50], ["MC", 27, 43],
      ["BU", 63, 18], ["BU", 37, 18],
    ],
    "0-2 0-3 0-4 1-2 2-3 3-4 4-5  1-6 2-6 3-7 4-8 5-8  6-7 7-8  6-9 7-9 7-10 8-10  9-10",
  ),
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

/** Positions next to each other, both ways. A goalkeeper has no neighbour. */
const NEIGHBOURS: [FootPos, FootPos][] = [
  ["DC", "DD"], ["DC", "DG"], ["DC", "MDC"], ["DD", "DG"], ["DD", "AD"], ["DG", "AG"], ["MDC", "MC"],
  ["MC", "MOC"], ["MOC", "BU"], ["MOC", "AG"], ["MOC", "AD"], ["AG", "AD"], ["AG", "BU"], ["AD", "BU"],
];
const NEAR = new Set(NEIGHBOURS.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));

export function fit(card: Card, pos: FootPos): 1 | 0.9 | 0.8 {
  if (card.pos === pos) return 1;
  return NEAR.has(`${card.pos}-${pos}`) ? 0.9 : 0.8;
}
