import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clampDay,
  dayLabel,
  monthGrid,
  moveDayByKey,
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

  it("moves a day, a week and to the week's ends with the keyboard", () => {
    // 17/12/2026 is a Thursday.
    assert.equal(moveDayByKey("2026-12-17", "ArrowLeft"), "2026-12-16");
    assert.equal(moveDayByKey("2026-12-17", "ArrowRight"), "2026-12-18");
    assert.equal(moveDayByKey("2026-12-17", "ArrowUp"), "2026-12-10");
    assert.equal(moveDayByKey("2026-12-17", "ArrowDown"), "2026-12-24");
    assert.equal(moveDayByKey("2026-12-17", "Home"), "2026-12-14");
    assert.equal(moveDayByKey("2026-12-17", "End"), "2026-12-20");
    // Already on Monday / Sunday: Home and End stay put.
    assert.equal(moveDayByKey("2026-12-14", "Home"), "2026-12-14");
    assert.equal(moveDayByKey("2026-12-20", "End"), "2026-12-20");
  });

  it("crosses month and year ends, leaving the page turn to the calendar", () => {
    assert.equal(moveDayByKey("2026-12-31", "ArrowRight"), "2027-01-01");
    assert.equal(moveDayByKey("2026-12-01", "ArrowUp"), "2026-11-24");
    // Home from Tuesday 01/12 lands on Monday 30/11, in the month before.
    assert.equal(moveDayByKey("2026-12-01", "Home"), "2026-11-30");
  });

  it("pages a month, or a year with Shift, keeping the day it can", () => {
    assert.equal(moveDayByKey("2026-12-17", "PageUp"), "2026-11-17");
    assert.equal(moveDayByKey("2026-12-17", "PageDown"), "2027-01-17");
    assert.equal(moveDayByKey("2027-01-31", "PageDown"), "2027-02-28");
    assert.equal(moveDayByKey("2026-12-17", "PageUp", true), "2025-12-17");
    assert.equal(moveDayByKey("2024-02-29", "PageDown", true), "2025-02-28");
  });

  it("ignores keys a date grid does not use", () => {
    assert.equal(moveDayByKey("2026-12-17", "Enter"), null);
    assert.equal(moveDayByKey("2026-12-17", " "), null);
    assert.equal(moveDayByKey("2026-12-17", "Tab"), null);
  });

  it("reads a day out in full in the viewer's language", () => {
    const vi = dayLabel("2026-12-17", "vi");
    assert.match(vi, /17/);
    assert.match(vi, /12/);
    assert.match(vi, /2026/);
    assert.match(vi, /Thứ/i);
    assert.match(dayLabel("2026-12-17", "en"), /Thursday/);
    // A calendar date, not an instant: never shifted a day by time zone.
    assert.match(dayLabel("2026-01-01", "en"), /January 1, 2026/);
  });
});
