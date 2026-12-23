import { describe, expect, it } from "vitest";
import { LENGTH, lens, project, turfMatrix, WIDTH, type View } from "./field";

const view: View = { width: 412, height: 560, x: 52, zoom: 1, lift: 0 };
/** A point through a CSS matrix3d, as the browser does it. */
const through = (m: number[], u: number, v: number) => {
  const w = m[3]! * u + m[7]! * v + m[15]!;
  return { x: (m[0]! * u + m[4]! * v + m[12]!) / w, y: (m[1]! * u + m[5]! * v + m[13]!) / w };
};

describe("la caméra du match", () => {
  it("montre le terrain sur la largeur de la tribune d’en face jusqu’au bord de l’image", () => {
    const l = lens(view);
    const far = project(l, 52, 0);
    const near = project(l, 52, WIDTH);
    expect(far.x).toBeCloseTo(206);
    expect(near.y).toBeGreaterThan(far.y + 200);
    expect(near.y).toBeLessThanOrEqual(view.height);
    // What is near is larger.
    expect(near.k).toBeGreaterThan(far.k * 1.3);
  });

  it("l’herbe et les joueurs passent par le même objectif", () => {
    for (const v of [view, { ...view, x: 88, zoom: 1.7, lift: 40, fx: 97, fy: 30 }]) {
      const l = lens(v);
      const matrix = turfMatrix(l, 14);
      for (const [x, y] of [[0, 0], [LENGTH, 0], [52, 34], [94, 60]] as const) {
        const a = project(l, x, y);
        // The picture of the grass starts 8 m behind the goal line, 6 m behind the touchline.
        const b = through(matrix, (x + 8) * 14, (y + 6) * 14);
        expect(b.x).toBeCloseTo(a.x, 3);
        expect(b.y).toBeCloseTo(a.y, 3);
      }
    }
  });

  it("le zoom garde en place ce qu’il vise", () => {
    const aimed = { ...view, x: 80, fx: 94, fy: 34 };
    const before = project(lens(aimed), 94, 34);
    const after = project(lens({ ...aimed, zoom: 1.6 }), 94, 34);
    // Drawn towards the middle, never away from it.
    expect(Math.abs(after.x - 206)).toBeLessThanOrEqual(Math.abs(before.x - 206) + 0.01);
    expect(after.k).toBeCloseTo(before.k * 1.6);
  });

  it("ce qui vole monte dans l’image", () => {
    const l = lens(view);
    expect(project(l, 52, 34, 4).y).toBeLessThan(project(l, 52, 34).y);
  });
});
