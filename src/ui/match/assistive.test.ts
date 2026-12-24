import { expect, it } from "vitest";
import { fromReader, readingTime } from "./assistive";

const press = { isTrusted: true, detail: 1, pointerType: "touch", width: 24, height: 24, pressure: 0.5 };

it("reconnaît l’appui d’un lecteur d’écran", () => {
  expect(fromReader(press)).toBe(false);
  expect(fromReader({ ...press, pressure: 0 })).toBe(false);
  expect(fromReader({ ...press, pointerType: "mouse", width: 1, height: 1, pressure: 0 })).toBe(false);
  // A key: no pointer, no count.
  expect(fromReader({ isTrusted: true, detail: 0, pointerType: "" })).toBe(false);
  // TalkBack: a pointer without a finger.
  expect(fromReader({ isTrusted: true, detail: 1, pointerType: "" })).toBe(true);
  expect(fromReader({ isTrusted: true, detail: 0, pointerType: "touch", width: 1, height: 1, pressure: 0 })).toBe(true);
  // A test or a script says nothing about the person.
  expect(fromReader({ ...press, isTrusted: false, pointerType: "" })).toBe(false);
});

it("laisse le temps de tout entendre", () => {
  expect(readingTime("Garder le plan. On ne change rien.")).toBeGreaterThan(3_000);
});
