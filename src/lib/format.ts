// Prompt B8, VIỆC 2 — CLAUDE.md mục 10: tiền VND định dạng "1.500.000₫",
// ngày dd/MM/yyyy, giờ HH:mm, múi giờ Asia/Ho_Chi_Minh cho mọi hiển thị.
// Nguồn sự thật duy nhất cho mọi định dạng tiền/ngày hiển thị cho người
// dùng — không dùng toLocaleString()/toLocaleDateString() trực tiếp ở nơi
// khác, vì chúng phụ thuộc locale/múi giờ mặc định của môi trường chạy
// (khác nhau giữa máy dev, server Vercel, và trình duyệt người dùng).

const HCM_TIME_ZONE = "Asia/Ho_Chi_Minh";

// The date formatters below take the visitor's interface language. Vietnamese
// ("vi", the default, so a caller that passes nothing reads exactly as before)
// keeps CLAUDE.md rule 10's dd/MM/yyyy; English reads "15 Dec 2026", which no
// reader can mistake for a US month-first date. The time zone never follows
// the language: every date is the Vietnam calendar day whichever is chosen.
// Server code gets the language from getLocale() (next-intl/server), client
// code from useLocale().
export type DateLocale = string;

function isEnglish(locale: DateLocale) {
  return locale.toLowerCase().startsWith("en");
}

function intlLocale(locale: DateLocale) {
  return isEnglish(locale) ? "en-US" : "vi-VN";
}

// English dates are assembled day-first from en-US pieces ("13 Sep 2026")
// rather than taken whole from en-GB, whose short month is "Sept" in current
// ICU builds but "Sep" in older ones — a server and a browser on different
// builds would then print the same date two ways.
function englishParts(value: Date | string | number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: HCM_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).formatToParts(toDate(value));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    day: get("day"),
    month: get("month"),
    year: get("year"),
  };
}

function toDate(value: Date | string | number) {
  return value instanceof Date ? value : new Date(value);
}

// "1.500.000₫" — dấu chấm ngăn cách hàng nghìn, không khoảng trắng trước ₫.
export function formatVND(amount: number) {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}₫`;
}

// "1.234" — plain integer counts (dashboard stat cards etc.), not a
// currency amount. vi-VN grouping uses "." as the thousands separator,
// unlike the "," a bare Number.prototype.toLocaleString() defaults to
// under the server/browser's own locale.
export function formatNumber(value: number) {
  return new Intl.NumberFormat("vi-VN").format(value);
}

// "4,8" — an average rating as people read it in Vietnamese, with a decimal
// comma. Half the screens showed "4.8" and half "4,8" (walkthrough of
// 19/11/2026: the browse card said 5,0, the provider's own reviews page
// 5.0). Not for structured data: schema.org ratingValue needs the dot.
export function formatRating(value: number) {
  return value.toFixed(1).replace(".", ",");
}

// "2" / "1,5" — Service.duration is stored in MINUTES, but a shoot length is
// always shown to the user in HOURS. Every screen used to decide for itself:
// the profile's services tab showed "2 giờ" while the booking wizard's
// package picker showed "120 phút" for the very same service, and the
// date step said "Thời lượng: 120 phút". This is the one place minutes
// become hours, so they can't drift apart again.
//
// Fractions are real (a 90-minute package is 1,5 giờ), so one decimal is
// kept and a whole number never shows a trailing ",0". vi-VN throughout,
// same deliberate choice as every other formatter in this file.
export function formatDurationHours(minutes: number) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(
    minutes / 60,
  );
}

// "2026-03-05" — today's calendar date in Vietnam (optionally shifted by
// whole days), in the yyyy-MM-dd shape date inputs and APIs exchange.
// en-CA is used only because it formats as yyyy-MM-dd; the timezone is what
// matters — a visitor's own clock could otherwise be a day off.
export function vietnamDateKey(offsetDays = 0) {
  const shifted = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: HCM_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(shifted);
}

// "05/03/2026" (vi) / "5 Mar 2026" (en)
export function formatDate(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  if (isEnglish(locale)) {
    const { day, month, year } = englishParts(value);
    return `${day} ${month} ${year}`;
  }
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: HCM_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(toDate(value));
}

// "14:30 05/03/2026" (vi) / "14:30, 5 Mar 2026" (en)
export function formatDateTime(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  const date = toDate(value);
  const time = formatTime(date, locale);
  return isEnglish(locale)
    ? `${time}, ${formatDate(date, locale)}`
    : `${time} ${formatDate(date, locale)}`;
}

// "14:30" — 24-hour in both languages.
export function formatTime(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  // en-GB, not en-US: en-US with hour12:false prints midnight as "24:00" in
  // some engines.
  return new Intl.DateTimeFormat(isEnglish(locale) ? "en-GB" : "vi-VN", {
    timeZone: HCM_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(toDate(value));
}

// "Tháng 9 năm 2026" (vi) / "September 2026" (en) — calendar-header
// granularity, not a full date.
//
// Capitalised by hand: Intl gives "tháng 9 năm 2026", correct mid-sentence
// but this is only ever used as a standalone label — a calendar header or
// the date line under a review — where a lowercase first word reads as a
// typo.
export function formatMonthYear(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  const label = new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: HCM_TIME_ZONE,
    month: "long",
    year: "numeric",
  }).format(toDate(value));
  return label.charAt(0).toLocaleUpperCase(intlLocale(locale)) + label.slice(1);
}

// "CN" / "T2" / "T3"... (vi) / "Sun" / "Mon"... (en) — day-of-week
// abbreviation for a calendar grid.
//
// NOT Intl's "vi-VN" short weekday: that returns "Thứ 2".."Thứ 7" for Monday
// through Saturday but a bare "CN" for Sunday. In a grid-cols-7 day strip the
// cells are ~30px wide on a phone, so "Thứ 2" wrapped at its space onto two
// lines while "CN" stayed on one — which pushed the day number in the Sunday
// cell ~22px above every other day's, and the column read as though it had
// jumped out of the row. These labels are uniform, 2-3 characters, and
// space-free, so no cell can wrap.
//
// Same vocabulary as WEEKDAY_SHORT_LABELS_VI in lib/constants (the fixed
// Monday-first month-grid header); kept as its own Sunday-first array here
// because importing constants would make lib/utils -> lib/format circular.
const WEEKDAY_SHORT_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;
const WEEKDAY_EN_ORDER = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatWeekdayShort(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  // Resolve which weekday it is in Asia/Ho_Chi_Minh rather than trusting the
  // runtime's own zone — same reason every other formatter here pins it.
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: HCM_TIME_ZONE,
    weekday: "short",
  }).format(toDate(value));
  if (isEnglish(locale)) return weekday;
  return WEEKDAY_SHORT_VI[WEEKDAY_EN_ORDER.indexOf(weekday)] ?? weekday;
}

// "Chủ Nhật, 13/09/2026" (vi) / "Sunday, 13 Sep 2026" (en) — the weekday,
// then the same date formatDate gives.
//
// This used to read "Chủ Nhật, 13 tháng 9": long-form and deliberately without
// a year, on the reasoning that an upcoming booking date reads more naturally
// that way. Two problems with that in practice. It was the one date display
// that didn't match CLAUDE.md rule 10's dd/MM/yyyy, and on the booking
// confirmation screen — where you are about to commit money and time — a date
// with no year is exactly the wrong place to be breezy. The weekday stays,
// because "is that a Sunday?" is the thing people actually check.
export function formatDateLong(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  const date = toDate(value);
  const weekday = new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: HCM_TIME_ZONE,
    weekday: "long",
  }).format(date);
  return `${weekday}, ${formatDate(date, locale)}`;
}

// "13 thg 9" (vi) / "13 Sep" (en) — compact day+month, no year/weekday
// (dropdown option labels).
export function formatDayMonth(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  if (isEnglish(locale)) {
    const { day, month } = englishParts(value);
    return `${day} ${month}`;
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: HCM_TIME_ZONE,
    day: "numeric",
    month: "short",
  }).format(toDate(value));
}

// "13/09" (vi) / "13 Sep" (en) — the shortest day+month, for a chip or a
// one-line summary where the year is obvious (the search bar's date, the
// map's "searched for" line, a request's expiry). Several screens used to cut
// formatDate()'s first five characters, which in English would have left
// "13 Se". Vietnamese stays the digits it always was.
export function formatDayMonthNumeric(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  if (isEnglish(locale)) return formatDayMonth(value, locale);
  return formatDate(value, locale).slice(0, 5);
}

// Monday-first column headers for a weekly grid: T2..T7, CN (vi) /
// Mon..Sun (en). Built from the same Sunday-first labels formatWeekdayShort
// uses, so a grid header and the day cells under it never disagree.
const WEEKDAY_HEADERS_VI = [...WEEKDAY_SHORT_VI.slice(1), WEEKDAY_SHORT_VI[0]];
const WEEKDAY_HEADERS_EN = [...WEEKDAY_EN_ORDER.slice(1), WEEKDAY_EN_ORDER[0]];

export function weekdayHeaders(locale: DateLocale = "vi"): readonly string[] {
  return isEnglish(locale) ? WEEKDAY_HEADERS_EN : WEEKDAY_HEADERS_VI;
}

// "CN, 13 thg 9" (vi) / "Sun, 13 Sep" (en) — compact weekday+day+month, no
// year (list-row labels).
export function formatWeekdayDayMonth(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  if (isEnglish(locale)) {
    const { weekday, day, month } = englishParts(value);
    return `${weekday}, ${day} ${month}`;
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: HCM_TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(toDate(value));
}

// "13 tháng 9" (vi) / "13 September" (en) — day + full month, no
// year/weekday (chat date separators).
export function formatDayMonthLong(
  value: Date | string | number,
  locale: DateLocale = "vi",
) {
  if (isEnglish(locale)) {
    const { day } = englishParts(value);
    const month = new Intl.DateTimeFormat("en-US", {
      timeZone: HCM_TIME_ZONE,
      month: "long",
    }).format(toDate(value));
    return `${day} ${month}`;
  }
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: HCM_TIME_ZONE,
    day: "numeric",
    month: "long",
  }).format(toDate(value));
}
