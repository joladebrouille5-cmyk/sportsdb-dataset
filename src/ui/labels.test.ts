import { describe, expect, it } from "vitest";
import { countryName, fold } from "./labels";
import type { Card } from "../game/types";

describe("labels", () => {
  it("fold: a search ignores case, accents and special letters", () => {
    expect(fold("Kylian Mbappé")).toBe("kylian mbappe");
    expect(fold("Jørgen Strand Larsen")).toBe("jorgen strand larsen");
    expect(fold("Barış Alper Yılmaz")).toBe("baris alper yilmaz");
    expect(fold("FC Köln")).toBe("fc koln");
    expect(fold("Łukasz")).toBe("lukasz");
    expect(fold("İlkay")).toBe("ilkay");
  });

  it("countryName: the country in French, from the flag code", () => {
    const c = (iso: string | undefined, nat?: string) => ({ iso, nat }) as Card;
    expect(countryName(c("fr", "France"))).toBe("France");
    expect(countryName(c("br", "Brazil"))).toBe("Brésil");
    expect(countryName(c("gb-eng", "England"))).toBe("Angleterre");
    expect(countryName(c(undefined, "Narnia"))).toBe("Narnia");
    expect(countryName(c(undefined))).toBe("");
  });
});
