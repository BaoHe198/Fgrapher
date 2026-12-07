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
