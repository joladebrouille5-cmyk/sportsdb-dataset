import { describe, expect, it } from "vitest";
import { closeOnBack, closeTopSheet, hasOpenSheet } from "./Sheet";

describe("closeOnBack", () => {
  it("closes what was opened last first, and forgets what was taken off", () => {
    const closed: string[] = [];
    expect(hasOpenSheet()).toBe(false);
    const search = closeOnBack(() => closed.push("search"));
    const sheet = closeOnBack(() => closed.push("sheet"));
    expect(closeTopSheet()).toBe(true);
    sheet();
    closeTopSheet();
    search();
    expect(closed).toEqual(["sheet", "search"]);
    expect(hasOpenSheet()).toBe(false);
    expect(closeTopSheet()).toBe(false);
  });
});
