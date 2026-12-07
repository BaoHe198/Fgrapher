import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clampDay,
  monthGrid,
  shiftDay,
  shiftMonth,
  weekdayIndex,
  withMonth,
} from "@/lib/calendar-grid";

describe("calendar grid", () => {
  it("starts every week on Monday", () => {
    // 01/12/2026 is a Tuesday, so the grid opens on Monday 30/11.
    const days = monthGrid("2026-12-01");
    assert.equal(days[0], "2026-11-30");
    assert.equal(days.length % 7, 0);
    assert.equal(weekdayIndex(days[0]), 0);
    assert.ok(days.includes("2026-12-31"));
    assert.equal(weekdayIndex(days.at(-1)!), 6);
  });

  it("moves across month and year ends", () => {
    assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
    assert.equal(shiftDay("2024-03-01", -1), "2024-02-29");
    assert.equal(shiftMonth("2026-12-01", 1), "2027-01-01");
    assert.equal(shiftMonth("2026-01-01", -13), "2024-12-01");
  });

  it("keeps the day when changing month, as far as the month allows", () => {
    assert.equal(withMonth("2026-01-31", 2026, 2), "2026-02-28");
    assert.equal(withMonth("2026-01-31", 2024, 2), "2024-02-29");
    assert.equal(withMonth("2026-12-07", 1990, 6), "1990-06-07");
  });

  it("clamps to the bounds", () => {
    assert.equal(clampDay("2026-12-01", "2026-12-07"), "2026-12-07");
    assert.equal(clampDay("2027-01-01", undefined, "2026-12-31"), "2026-12-31");
    assert.equal(
      clampDay("2026-12-10", "2026-12-07", "2026-12-31"),
      "2026-12-10",
    );
  });
});
