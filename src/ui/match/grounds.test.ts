import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GROUND_HEIGHT, groundOf } from "./grounds";

/** The height written in the header of a lossy WebP file. */
const heightOf = (file: string): number => {
  const data = readFileSync(`public/${file}`);
  expect(data.toString("latin1", 12, 16)).toBe("VP8 ");
  return data.readUInt16LE(28) & 0x3fff;
};

describe("les photos des stades", () => {
  it("ont toutes la hauteur que les écrans connaissent avant de les charger", () => {
    const files = new Set(Array.from({ length: 200 }, (_, i) => groundOf(i).src));
    expect(files.size).toBe(5);
    for (const file of files) expect(heightOf(file), file).toBe(GROUND_HEIGHT);
  });
});
