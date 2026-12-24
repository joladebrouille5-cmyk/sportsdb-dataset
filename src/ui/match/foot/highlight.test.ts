import { describe, expect, it } from "vitest";
import type { Card } from "../../../data/types";
import { highlightOf } from "./highlight";
import type { Told } from "./script";

const card = (id: string) => ({ id, short: id }) as Card;
const cast = new Map(["buteur", "passeur", "entrant", "sortant"].map((id) => [id, card(id)]));
const tell = (event: object) => highlightOf({ min: 30, text: "…", side: "home", ...event } as Told, cast);

describe("ce que dit le bandeau", () => {
  it("un but : le buteur, aux couleurs de son club", () => {
    expect(tell({ t: "goal", kind: "tete", scorer: "buteur" })).toMatchObject({ label: "But", side: 0, card: { id: "buteur" } });
    expect(tell({ t: "goal", kind: "penalty", scorer: "buteur", side: "away" })).toMatchObject({ label: "But sur penalty", side: 1 });
  });

  it("un but contre son camp compte pour les autres, le joueur reste montré avec son club", () => {
    expect(tell({ t: "goal", kind: "csc", scorer: "buteur", side: "home" })).toMatchObject({ label: "But contre son camp", side: 1 });
  });

  it("un penalty manqué se dit, une autre occasion dit comment elle finit", () => {
    expect(tell({ t: "chance", outcome: "arret", penalty: true, player: "buteur" })).toMatchObject({ label: "Penalty manqué" });
    expect(tell({ t: "chance", outcome: "poteau", player: "buteur" })).toMatchObject({ label: "Poteau" });
  });

  it("un changement montre celui qui entre", () => {
    expect(tell({ t: "sub", in: "entrant", out: "sortant" })).toMatchObject({ label: "Changement", card: { id: "entrant" } });
  });

  it("les chiffres d'un quart d'heure ne sont pas un temps fort", () => {
    expect(tell({ t: "phase" })).toBeNull();
  });
});
