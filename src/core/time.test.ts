import { describe, expect, it } from "vitest";
import { dayKey, msUntilNextDay, weekKey, msUntilDayAfter } from "./time";

describe("time", () => {
  it("dayKey change à minuit local", () => {
    expect(dayKey(new Date(2026, 11, 16, 23, 59, 59))).toBe("2026-12-16");
    expect(dayKey(new Date(2026, 11, 17, 0, 0, 0))).toBe("2026-12-17");
  });
  it("weekKey suit la semaine ISO", () => {
    expect(weekKey(new Date(2026, 11, 31))).toBe("2026-W53");
    expect(weekKey(new Date(2026, 11, 16))).toBe("2026-W51");
    expect(weekKey(new Date(2027, 0, 3))).toBe("2026-W53");
    expect(weekKey(new Date(2027, 0, 4))).toBe("2027-W01");
  });
  it("msUntilNextDay compte jusqu'à minuit local", () => {
    expect(msUntilNextDay(new Date(2026, 11, 16, 23, 0, 0))).toBe(3_600_000);
  });
});

describe("l'attente du lendemain", () => {
  const now = new Date(2027, 0, 6, 22, 0);
  it("court jusqu'à minuit, ou jusqu'au lendemain du dernier jour pris si l'horloge a reculé", () => {
    expect(msUntilDayAfter(null, now)).toBe(2 * 3_600_000);
    expect(msUntilDayAfter("2027-01-06", now)).toBe(2 * 3_600_000);
    expect(msUntilDayAfter("2027-01-05", now)).toBe(2 * 3_600_000);
    expect(msUntilDayAfter("2027-01-08", now)).toBe(50 * 3_600_000);
  });
});
