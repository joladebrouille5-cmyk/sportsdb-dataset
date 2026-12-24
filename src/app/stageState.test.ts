import { describe, expect, it } from "vitest";
import type { Screen } from "./nav";
import { barTab, entered, entering, initStage, left, navigate, onView, type StageState } from "./stageState";

const collection: Screen = { id: "collection" };
const card: Screen = { id: "card", cardId: "a" };
const store: Screen = { id: "store" };
const hub: Screen = { id: "hub" };

const at = (screen: Screen, depth = 1) => ({ key: `${depth}:${screen.id}`, screen });
/** What is in the page, from the bottom up. */
const roles = (s: StageState<Screen>) => ({
  under: s.under?.screen.id ?? null,
  top: `${s.top.screen.id} ${s.phase}`,
  leaving: s.leaving?.screen.id ?? null,
});
/** The collection, then a card pushed over it and starting to enter. */
function cardEntering() {
  const pushed = navigate(initStage(at(collection)), at(card, 2), 1);
  return entering(pushed, pushed.top.n);
}

describe("stage", () => {
  it("keeps the screen being left underneath until the next has entered", () => {
    let s = navigate(initStage(at(collection)), at(card, 2), 1);
    expect(roles(s)).toEqual({ under: "collection", top: "card waiting", leaving: null });
    expect(onView(s).screen).toBe(collection);
    s = entering(s, s.top.n);
    expect(onView(s).screen).toBe(card);
    s = entered(s, s.top.n);
    expect(roles(s)).toEqual({ under: null, top: "card there", leaving: null });
  });

  it("changes nothing when nothing is asked", () => {
    const s = cardEntering();
    expect(navigate(s, at(card, 2), 1)).toBe(s);
  });

  it("turns a back during the entrance into a reversal: the card leaves over the collection", () => {
    const before = cardEntering();
    let s = navigate(before, at(collection), -1);
    expect(roles(s)).toEqual({ under: null, top: "collection there", leaving: "card" });
    expect(onView(s).screen).toBe(collection);
    // The same screen as before, not a new one: it keeps its state.
    expect(s.top.n).toBe(before.under!.n);
    s = left(s, s.leaving!.n);
    expect(roles(s)).toEqual({ under: null, top: "collection there", leaving: null });
  });

  it("drops at once a screen that was never shown", () => {
    const s = navigate(navigate(initStage(at(collection)), at(card, 2), 1), at(collection), -1);
    expect(roles(s)).toEqual({ under: null, top: "collection there", leaving: null });
  });

  it("puts the screen that was entering underneath the next one", () => {
    let s = navigate(initStage(at(collection)), at(store), 0);
    s = entering(s, s.top.n);
    s = navigate(s, at(hub), 0);
    expect(roles(s)).toEqual({ under: "store", top: "hub waiting", leaving: null });
    expect(onView(s).screen).toBe(store);
  });

  it("keeps the screen on view underneath when the one waiting is replaced", () => {
    let s = navigate(initStage(at(collection)), at(store), 0);
    s = navigate(s, at(hub), 0);
    expect(roles(s)).toEqual({ under: "collection", top: "hub waiting", leaving: null });
  });

  it("does not let a screen that is leaving linger under another navigation", () => {
    let s = navigate(cardEntering(), at(collection), -1);
    s = navigate(s, at(card, 2), 1);
    expect(roles(s)).toEqual({ under: "collection", top: "card waiting", leaving: null });
    expect(s.top.n).toBeGreaterThan(2);
  });

  it("ignores the reports of a screen that is no longer the one coming in", () => {
    const first = navigate(initStage(at(collection)), at(store), 0);
    const s = navigate(first, at(hub), 0);
    expect(entering(s, first.top.n)).toBe(s);
    expect(entered(s, first.top.n)).toBe(s);
    expect(left(s, first.top.n)).toBe(s);
  });
});

describe("barTab", () => {
  it("answers the finger at once from tab to tab, and otherwise follows the screen on view", () => {
    expect(barTab(hub, store)).toBe("hub");
    expect(barTab(card, collection)).toBe("collection");
    expect(barTab(collection, card)).toBeNull();
    expect(barTab(card, card)).toBeNull();
    expect(barTab(collection, collection)).toBe("collection");
  });
});
