import { expect, it } from "vitest";
import { clockFace, minuteLabel } from "./minutes";

it("écrit la minute d’un temps fort", () => {
  expect([minuteLabel(7), minuteLabel(90), minuteLabel(93)]).toEqual(["7’", "90’", "90+3’"]);
});

it("arrête la montre à 90:00 et compte le temps ajouté à part", () => {
  expect(clockFace(0)).toEqual({ time: "00:00", added: 0 });
  expect(clockFace(22.5)).toEqual({ time: "22:30", added: 0 });
  expect(clockFace(90)).toEqual({ time: "90:00", added: 0 });
  expect(clockFace(91.4)).toEqual({ time: "90:00", added: 2 });
});
