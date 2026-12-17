// Month arithmetic for the hand-drawn calendars (DateCalendar,
// MultiDateCalendar). Day keys are calendar dates ("2026-12-07"), not
// instants: they are handled as UTC midnights so the grid never shifts a day
// with the viewer's time zone.

function keyToUtc(key: string) {
  return new Date(`${key}T00:00:00.000Z`);
}

function utcToKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** "2026-12-07" -> "2026-12-01". */
export function monthStart(key: string) {
  return `${key.slice(0, 7)}-01`;
}

/** The first of the month `months` away from `firstOfMonth`. */
export function shiftMonth(firstOfMonth: string, months: number) {
  const date = keyToUtc(firstOfMonth);
  date.setUTCMonth(date.getUTCMonth() + months);
  return utcToKey(date);
}

/** The day `days` away from `key`. */
export function shiftDay(key: string, days: number) {
  const date = keyToUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToKey(date);
}

/** 0 for Monday through 6 for Sunday (Vietnamese weeks start on Monday). */
export function weekdayIndex(key: string) {
  return (keyToUtc(key).getUTCDay() + 6) % 7;
}

/** The days of a month's grid, whole weeks from Monday, including the
 *  neighbouring months' days that fill the first and last week. */
export function monthGrid(firstOfMonth: string) {
  const first = keyToUtc(firstOfMonth);
  const offset = weekdayIndex(firstOfMonth);
  const nextMonth = keyToUtc(shiftMonth(firstOfMonth, 1)).getTime();
  const length =
    Math.ceil((offset + (nextMonth - first.getTime()) / 86_400_000) / 7) * 7;
  return Array.from({ length }, (_, i) => shiftDay(firstOfMonth, i - offset));
}

/** Keeps `key` within [min, max]; either bound may be missing. */
export function clampDay(key: string, min?: string, max?: string) {
  if (min && key < min) return min;
  if (max && key > max) return max;
  return key;
}

/** `key` moved to `year`/`month`, keeping its day where that month has it
 *  (31/01 to February lands on the 28th or 29th). */
export function withMonth(key: string, year: number, month: number) {
  const first = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  const last = shiftDay(shiftMonth(first, 1), -1);
  const day = Math.min(Number(key.slice(8, 10)), Number(last.slice(8, 10)));
  return `${first.slice(0, 8)}${String(day).padStart(2, "0")}`;
}

/**
 * Where a key pressed on a day of a date grid moves to, or null for a key
 * the grid leaves alone. The same keys as every date grid: arrows a day or
 * a week, Home and End the week's Monday and Sunday, Page Up and Page Down
 * a month (a year with Shift), keeping the day where the month has it.
 *
 * Shared by DateCalendar, MultiDateCalendar (Bản đồ F's date filter) and the
 * work calendar's MonthGrid, so the three answer the keyboard alike. The
 * result may fall outside the month on screen; each calendar decides whether
 * that turns the page or is clamped.
 */
export function moveDayByKey(focused: string, key: string, shiftKey = false) {
  switch (key) {
    case "ArrowLeft":
      return shiftDay(focused, -1);
    case "ArrowRight":
      return shiftDay(focused, 1);
    case "ArrowUp":
      return shiftDay(focused, -7);
    case "ArrowDown":
      return shiftDay(focused, 7);
    case "Home":
      return shiftDay(focused, -weekdayIndex(focused));
    case "End":
      return shiftDay(focused, 6 - weekdayIndex(focused));
    case "PageUp":
    case "PageDown": {
      const months = (key === "PageUp" ? -1 : 1) * (shiftKey ? 12 : 1);
      const first = shiftMonth(monthStart(focused), months);
      return withMonth(
        focused,
        Number(first.slice(0, 4)),
        Number(first.slice(5, 7)),
      );
    }
    default:
      return null;
  }
}

/** A day read out in full in the viewer's language, for a screen reader:
 *  "Thứ Năm, 17 tháng 12, 2026" / "Thursday, December 17, 2026". */
export function dayLabel(key: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(keyToUtc(key));
}
