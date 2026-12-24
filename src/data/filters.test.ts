import { describe, expect, it } from "vitest";
import { filterCards, sortCards } from "./filters";
import type { Card } from "./types";

function card(id: string, over: Partial<Card> = {}): Card {
  return {
    id,
    pid: id,
    sport: "foot",
    name: id,
    short: id,
    pos: "MC",
    note: 70,
    rarity: 1,
    stats: [50, 50, 50],
    nation: "fr",
    club: "c1",
    league: "l1",
    born: null,
    img: "",
    imgHi: null,
    facts: [],
    ...over,
  };
}

const mbappe = card("mbappe", { name: "Kylian Mbappé", short: "Mbappé", pos: "BU", note: 97, rarity: 3 });
const kane = card("kane", { name: "Harry Kane", short: "Kane", pos: "BU", note: 97, rarity: 3, nation: "gb-eng", league: "l2", club: "c2" });
const odegaard = card("odegaard", { name: "Martin Ødegaard", short: "Ødegaard", pos: "MOC", note: 88, rarity: 3, nation: "no", league: "l2", club: "c3" });
const keeper = card("keeper", { name: "Éric Abeille", short: "Abeille", pos: "G", note: 64, rarity: 0 });
const winger = card("winger", { name: "Zacharie N’Dri", short: "N’Dri", pos: "AG", note: 70, rarity: 1, league: "l2", club: "c2" });
const all = [winger, kane, keeper, odegaard, mbappe];
const owned = { kane: { at: 10, seen: true }, keeper: { at: 30, seen: false } };
const ids = (cards: Card[]) => cards.map((c) => c.id);

describe("filterCards", () => {
  const find = (q: string) => ids(filterCards(all, { owned: "all", q }, {}));

  it("ignores accents and case in a search", () => {
    expect(find("mbappe")).toEqual(["mbappe"]);
    expect(find("  MBAPPÉ ")).toEqual(["mbappe"]);
    expect(find("eric")).toEqual(["keeper"]);
  });

  it("finds letters a keyboard does not carry, and a straight apostrophe", () => {
    expect(find("odegaard")).toEqual(["odegaard"]);
    expect(find("n'dri")).toEqual(["winger"]);
  });

  it("matches the full name and the short one", () => {
    expect(find("harry k")).toEqual(["kane"]);
    expect(find("zzz")).toEqual([]);
    expect(find("   ")).toEqual(ids(all));
  });

  it("separates the cards owned from the missing ones", () => {
    expect(ids(filterCards(all, { owned: "owned" }, owned))).toEqual(["kane", "keeper"]);
    expect(ids(filterCards(all, { owned: "missing" }, owned))).toEqual(["winger", "odegaard", "mbappe"]);
    expect(ids(filterCards(all, { owned: "owned" }, {}))).toEqual([]);
  });

  it("adds filters up", () => {
    expect(ids(filterCards(all, { owned: "all", league: "l2" }, owned))).toEqual(["winger", "kane", "odegaard"]);
    expect(ids(filterCards(all, { owned: "all", league: "l2", club: "c2" }, owned))).toEqual(["winger", "kane"]);
    expect(ids(filterCards(all, { owned: "all", league: "l2", rarity: 3, pos: "BU" }, owned))).toEqual(["kane"]);
    expect(ids(filterCards(all, { owned: "missing", nation: "fr", rarity: 0 }, owned))).toEqual([]);
    expect(ids(filterCards(all, { owned: "owned", q: "a", rarity: 0 }, owned))).toEqual(["keeper"]);
  });
});

describe("sortCards", () => {
  it("sorts by rating, equal ratings by name, without touching the list", () => {
    expect(ids(sortCards(all, "note", {}))).toEqual(["kane", "mbappe", "odegaard", "winger", "keeper"]);
    expect(ids(sortCards([...all].reverse(), "note", {}))).toEqual(["kane", "mbappe", "odegaard", "winger", "keeper"]);
    expect(ids(all)).toEqual(["winger", "kane", "keeper", "odegaard", "mbappe"]);
  });

  it("puts the latest cards owned first, the others by rating", () => {
    expect(ids(sortCards(all, "recent", owned))).toEqual(["keeper", "kane", "mbappe", "odegaard", "winger"]);
  });

  it("sorts by name as French does", () => {
    expect(ids(sortCards(all, "name", {}))).toEqual(["keeper", "kane", "mbappe", "odegaard", "winger"]);
  });

  it("sorts from the goal to the front, then by rating", () => {
    // G, then MOC before AG, then the two strikers.
    expect(ids(sortCards(all, "pos", {}))).toEqual(["keeper", "odegaard", "winger", "kane", "mbappe"]);
  });
});
