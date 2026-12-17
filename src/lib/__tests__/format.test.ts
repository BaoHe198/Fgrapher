import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  formatDate,
  formatDateLong,
  formatDateTime,
  formatDayMonthNumeric,
  formatDurationHours,
  formatMonthYear,
  formatTime,
  formatWeekdayShort,
  weekdayHeaders,
} from "@/lib/format";
import { formatRelativeTime } from "@/lib/utils";

// A Sunday (13/09/2026) at 17:00 UTC. In Asia/Ho_Chi_Minh (UTC+7) that is
// already 00:00 on Monday 14/09 — the cases below rely on that, because the
// whole point of these formatters is that they pin the zone instead of
// trusting whatever the machine running the tests happens to use.
const SUNDAY_HCM = new Date("2026-09-13T03:00:00.000Z");
const SUNDAY_UTC_BUT_MONDAY_HCM = new Date("2026-09-13T17:00:00.000Z");

describe("formatDateLong", () => {
  it("reads weekday + dd/MM/yyyy", () => {
    assert.equal(formatDateLong(SUNDAY_HCM), "Chủ Nhật, 13/09/2026");
  });

  it("keeps the year — this is the booking confirmation screen", () => {
    // The old long form ("Chủ Nhật, 13 tháng 9") dropped it, which is the one
    // place a missing year actually costs someone money.
    assert.match(formatDateLong(SUNDAY_HCM), /2026$/);
  });

  it("uses the same numeric date as formatDate, not its own spelling", () => {
    assert.ok(formatDateLong(SUNDAY_HCM).endsWith(formatDate(SUNDAY_HCM)));
  });

  it("resolves the weekday in Asia/Ho_Chi_Minh, not the runtime zone", () => {
    assert.match(formatDateLong(SUNDAY_UTC_BUT_MONDAY_HCM), /^Thứ Hai, 14\/09/);
  });

  it("accepts the ISO strings that come back from JSON responses", () => {
    assert.equal(
      formatDateLong(SUNDAY_HCM.toISOString()),
      "Chủ Nhật, 13/09/2026",
    );
  });
});

describe("formatWeekdayShort", () => {
  it("gives every weekday a short, space-free label", () => {
    // "Thứ 2" (what vi-VN's own short form returns) wraps in a ~30px calendar
    // cell; these never can.
    const labels = Array.from({ length: 7 }, (_, i) =>
      formatWeekdayShort(new Date(`2026-09-${13 + i}T03:00:00.000Z`)),
    );
    assert.deepEqual(labels, ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]);
    for (const label of labels) assert.doesNotMatch(label, /\s/);
  });
});

describe("formatDurationHours", () => {
  it("turns stored minutes into the hours users read", () => {
    assert.equal(formatDurationHours(120), "2");
    assert.equal(formatDurationHours(90), "1,5");
    assert.equal(formatDurationHours(30), "0,5");
  });

  it("never shows a trailing ,0 on a whole number of hours", () => {
    assert.equal(formatDurationHours(60), "1");
  });
});

describe("English dates", () => {
  it("reads day-first with a spelled month, in Vietnam's time zone", () => {
    assert.equal(formatDate(SUNDAY_HCM, "en"), "13 Sep 2026");
    // 17:00 UTC on the 13th is already the 14th in Ho Chi Minh City.
    assert.equal(formatDate(SUNDAY_UTC_BUT_MONDAY_HCM, "en"), "14 Sep 2026");
  });

  it("gives English weekdays and keeps the year on the long form", () => {
    assert.equal(formatDateLong(SUNDAY_HCM, "en"), "Sunday, 13 Sep 2026");
    assert.equal(formatWeekdayShort(SUNDAY_HCM, "en"), "Sun");
  });

  it("leaves Vietnamese untouched when no language is passed", () => {
    assert.equal(formatDate(SUNDAY_HCM), formatDate(SUNDAY_HCM, "vi"));
    assert.equal(formatDate(SUNDAY_HCM), "13/09/2026");
  });
});

describe("short day+month and grid headers", () => {
  it("keeps the Vietnamese dd/MM digits", () => {
    assert.equal(formatDayMonthNumeric(SUNDAY_HCM), "13/09");
    assert.equal(formatDayMonthNumeric(SUNDAY_HCM, "vi"), "13/09");
    assert.equal(formatDayMonthNumeric(SUNDAY_UTC_BUT_MONDAY_HCM), "14/09");
  });

  it("spells the month in English instead of cutting a date in half", () => {
    assert.equal(formatDayMonthNumeric(SUNDAY_HCM, "en"), "13 Sep");
    assert.equal(
      formatDayMonthNumeric(SUNDAY_UTC_BUT_MONDAY_HCM, "en"),
      "14 Sep",
    );
  });

  it("labels a Monday-first week in the interface language", () => {
    assert.deepEqual(
      [...weekdayHeaders()],
      ["T2", "T3", "T4", "T5", "T6", "T7", "CN"],
    );
    assert.deepEqual(
      [...weekdayHeaders("en")],
      ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    );
  });
});

describe("Vietnamese stays byte-identical with or without a locale", () => {
  it("prints the same text for no locale and vi", () => {
    for (const value of [SUNDAY_HCM, SUNDAY_UTC_BUT_MONDAY_HCM]) {
      assert.equal(formatDateTime(value, "vi"), formatDateTime(value));
      assert.equal(formatTime(value, "vi"), formatTime(value));
      assert.equal(formatMonthYear(value, "vi"), formatMonthYear(value));
    }
    assert.equal(formatDateTime(SUNDAY_HCM), "10:00 13/09/2026");
  });

  it("keeps the 24-hour clock and Vietnam's zone in English", () => {
    assert.equal(formatTime(SUNDAY_UTC_BUT_MONDAY_HCM, "en"), "00:00");
    assert.equal(formatDateTime(SUNDAY_HCM, "en"), "10:00, 13 Sep 2026");
    assert.equal(formatMonthYear(SUNDAY_HCM, "en"), "September 2026");
  });
});

describe("formatRelativeTime", () => {
  const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);

  it("keeps the Vietnamese wording by default", () => {
    assert.equal(formatRelativeTime(minutesAgo(5)), "5 phút trước");
    assert.equal(formatRelativeTime(minutesAgo(180)), "3 giờ trước");
  });

  it("speaks English when the interface is English", () => {
    assert.equal(formatRelativeTime(minutesAgo(5), "en"), "5 minutes ago");
    assert.equal(formatRelativeTime(minutesAgo(180), "en"), "3 hours ago");
    assert.doesNotMatch(
      formatRelativeTime(minutesAgo(60 * 24 * 10), "en"),
      /\//,
    );
  });
});
