import { describe, expect, it } from "vitest";
import { backAction, navReducer, tabOf, type NavState } from "./nav";

const at = (...ids: NavState["stack"]): NavState => ({ stack: ids, dir: 0 });

describe("navReducer", () => {
  it("push stacks a screen and slides forward", () => {
    const st = navReducer(at({ id: "hub" }), { t: "push", s: { id: "store" } });
    expect(st.stack.map((s) => s.id)).toEqual(["hub", "store"]);
    expect(st.dir).toBe(1);
  });

  it("pop removes the top screen and slides back", () => {
    const st = navReducer(at({ id: "hub" }, { id: "store" }), { t: "pop" });
    expect(st.stack.map((s) => s.id)).toEqual(["hub"]);
    expect(st.dir).toBe(-1);
  });

  it("pop never empties a one-screen stack", () => {
    const start = at({ id: "hub" });
    expect(navReducer(start, { t: "pop" })).toEqual(start);
  });

  it("pop does nothing from a match in progress", () => {
    const start = at({ id: "hub" }, { id: "match" });
    expect(navReducer(start, { t: "pop" })).toEqual(start);
  });

  it("replace swaps the top screen", () => {
    const st = navReducer(at({ id: "boot" }), { t: "replace", s: { id: "hub" } });
    expect(st.stack.map((s) => s.id)).toEqual(["hub"]);
  });

  it("tab resets the stack to the tab screen with dir 0", () => {
    const st = navReducer(at({ id: "hub" }, { id: "card", cardId: "x" }), { t: "tab", tab: "store" });
    expect(st.stack).toEqual([{ id: "store" }]);
    expect(st.dir).toBe(0);
  });
});

describe("backAction", () => {
  it("does nothing during a match, even alone on the stack", () => {
    expect(backAction([{ id: "match" }])).toBe("nothing");
    expect(backAction([{ id: "hub" }, { id: "match" }])).toBe("nothing");
  });

  it("minimises on a one-screen stack", () => {
    expect(backAction([{ id: "hub" }])).toBe("minimise");
  });

  it("pops on a two-screen stack", () => {
    expect(backAction([{ id: "hub" }, { id: "store" }])).toBe("pop");
  });

  it("closes an open sheet before popping the screen", () => {
    expect(backAction([{ id: "hub" }, { id: "store" }], true)).toBe("close-sheet");
  });

  it("closes an open sheet at the root instead of minimising", () => {
    expect(backAction([{ id: "hub" }], true)).toBe("close-sheet");
  });

  it("still does nothing during a match when a sheet is open", () => {
    expect(backAction([{ id: "hub" }, { id: "match" }], true)).toBe("nothing");
  });
});

describe("tabOf", () => {
  it("names the tab a screen is, and none for a screen pushed over one", () => {
    expect(tabOf({ id: "collection" })).toBe("collection");
    expect(tabOf({ id: "card", cardId: "foot:1" })).toBeNull();
    expect(tabOf({ id: "kit" })).toBeNull();
  });
});
