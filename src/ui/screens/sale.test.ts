import { describe, expect, it } from "vitest";
import type { Screen } from "../../app/nav";
import { afterSale } from "./sale";
import { wayOut } from "../pack/wayOut";

describe("after a sale", () => {
  it("goes back to the collection, where it was left when the card was opened from it", () => {
    const card: Screen = { id: "card", cardId: "x" };
    expect(afterSale([{ id: "collection" }, card])).toEqual({ t: "pop" });
    expect(afterSale([{ id: "hub" }, card])).toEqual({ t: "tab", tab: "collection" });
    expect(afterSale([card])).toEqual({ t: "tab", tab: "collection" });
  });
});

describe("after a pack", () => {
  it("goes back to where the pack was taken, or to the store when there is nothing under it", () => {
    expect(wayOut(2, "classique")).toEqual({ t: "pop" });
    expect(wayOut(3, "classique")).toEqual({ t: "pop" });
    expect(wayOut(1, "classique")).toEqual({ t: "tab", tab: "store" });
  });
});
