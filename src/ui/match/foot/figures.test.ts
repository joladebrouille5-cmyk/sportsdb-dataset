import { describe, expect, it } from "vitest";
import { readLook } from "./figures";

type Rgb = [number, number, number];
const SHIRT: Rgb = [30, 60, 200];

/** A portrait on a transparent background: hair, face, shoulders, each painted by a function of the place. */
function portrait(hair: (x: number, y: number) => Rgb | null, face: (x: number, y: number) => Rgb) {
  const [width, height] = [100, 120];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 4; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const head = Math.abs(x - 50) <= 12 && y < 34;
      const colour = head ? (y < 13 ? hair(x, y) : face(x, y)) : y >= 40 && Math.abs(x - 50) < 34 ? SHIRT : y >= 34 && Math.abs(x - 50) < 7 ? face(x, y) : null;
      if (colour) data.set([...colour, 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}
const near = (css: string | null, [r, g, b]: Rgb) => {
  const got = css!.match(/\d+/g)!.map(Number);
  [r, g, b].forEach((v, i) => expect(Math.abs(got[i]! - v)).toBeLessThan(12));
};
const [pale, dark, brown, black]: Rgb[] = [[226, 178, 150], [92, 58, 42], [84, 58, 38], [24, 18, 16]];

describe("readLook", () => {
  it("lit la peau et les cheveux d’un portrait net", () => {
    for (const [skin, hair] of [[pale, brown], [dark, black]] as const) {
      const look = readLook(portrait(() => hair, () => skin));
      near(look.skin, skin);
      near(look.hair, hair);
    }
  });

  it("ne devine pas la peau d’un visage à moitié dans l’ombre", () => {
    const look = readLook(portrait(() => black, (x) => (x < 48 ? [230, 180, 150] : [70, 40, 30])));
    expect(look.skin).toBeNull();
    expect(look.hair).not.toBeNull();
  });

  it("ne prend pas un bonnet ou un bandeau pour des cheveux", () => {
    expect(readLook(portrait(() => [30, 80, 210], () => pale)).hair).toBeNull();
    expect(readLook(portrait((x) => (x % 2 ? [240, 240, 240] : black), () => pale)).hair).toBeNull();
  });

  it("ne lit rien sans visage : photo vide, ou les épaules seules", () => {
    const empty = { data: new Uint8ClampedArray(100 * 120 * 4), width: 100, height: 120 };
    expect(readLook(empty)).toEqual({ skin: null, hair: null });
    const cropped = portrait(() => SHIRT, () => SHIRT);
    for (let y = 0; y < 34; y++) for (let x = 0; x < 100; x++) cropped.data.set([...SHIRT, 255], (y * 100 + x) * 4);
    expect(readLook(cropped)).toEqual({ skin: null, hair: null });
  });
});
