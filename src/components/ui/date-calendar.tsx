"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  clampDay,
  monthGrid,
  monthStart,
  shiftDay,
  shiftMonth,
  weekdayIndex,
  withMonth,
} from "@/lib/calendar-grid";
import { cn } from "@/lib/utils";
import { vietnamDateKey } from "@/lib/vietnam/date";

interface DateCalendarProps {
  /** "yyyy-MM-dd", or "" for none. */
  value: string;
  /** Called with the day pressed, or "" when cleared. */
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  className?: string;
}

type View = "days" | "months" | "years";

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const YEARS_PER_PAGE = 12;

const NAV =
  "focus-ring grid size-9 place-items-center rounded-full text-text-secondary transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken hover:text-text-primary disabled:pointer-events-none disabled:opacity-30";
const TILE =
  "focus-ring h-11 rounded-[var(--fg-radius-md)] text-body-sm transition-colors duration-[var(--fg-dur-150)] disabled:pointer-events-none disabled:opacity-30";

/**
 * The month calendar DateField opens on a computer, in place of the
 * browser's own (owner, 07/12/2026: Chrome's grey box with arrows pointing
 * up and down looked foreign on the page). Weeks start on Monday, as
 * Vietnamese calendars do; today wears a dot; the chosen day is filled.
 *
 * Pressing the month's name lists the months, and pressing the year there
 * lists years, so a birth date thirty years back is three presses away, not
 * three hundred and sixty.
 *
 * The keyboard works the way it does in every date grid: arrows move a day
 * or a week, Page Up and Page Down a month, Home and End to the week's ends,
 * Enter picks.
 */
export function DateCalendar({
  value,
  onChange,
  min,
  max,
  className,
}: DateCalendarProps) {
  const t = useTranslations("uiKit.dateField");
  const today = vietnamDateKey();
  const [focused, setFocused] = React.useState(() =>
    clampDay(value || today, min, max),
  );
  const [view, setView] = React.useState<View>("days");
  const month = monthStart(focused);
  const year = Number(focused.slice(0, 4));
  const monthNumber = Number(focused.slice(5, 7));

  // Focus follows the roving day after a keypress, a view change and the
  // popup opening (the effect's first run), not after the arrow buttons:
  // someone pressing "next month" twice keeps their place on the button.
  const gridRef = React.useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = React.useState(0);
  const requestFocus = () => setFocusRequest((n) => n + 1);
  React.useEffect(() => {
    gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [focusRequest]);

  const inRange = (key: string) => (!min || key >= min) && (!max || key <= max);
  const minMonth = min ? monthStart(min) : undefined;
  const maxMonth = max ? monthStart(max) : undefined;
  const minYear = min ? Number(min.slice(0, 4)) : undefined;
  const maxYear = max ? Number(max.slice(0, 4)) : undefined;

  const go = (key: string, focus = true) => {
    setFocused(clampDay(key, min, max));
    if (focus) requestFocus();
  };
  const switchView = (next: View) => {
    setView(next);
    requestFocus();
  };

  const onDayKey = (event: React.KeyboardEvent) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => shiftDay(focused, -1),
      ArrowRight: () => shiftDay(focused, 1),
      ArrowUp: () => shiftDay(focused, -7),
      ArrowDown: () => shiftDay(focused, 7),
      Home: () => shiftDay(focused, -weekdayIndex(focused)),
      End: () => shiftDay(focused, 6 - weekdayIndex(focused)),
      PageUp: () =>
        withMonth(
          focused,
          ...yearMonth(shiftMonth(month, event.shiftKey ? -12 : -1)),
        ),
      PageDown: () =>
        withMonth(
          focused,
          ...yearMonth(shiftMonth(month, event.shiftKey ? 12 : 1)),
        ),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    go(move());
  };

  const showMonth = (offset: number) =>
    go(withMonth(focused, ...yearMonth(shiftMonth(month, offset))), false);
  const showYear = (target: number, focus = false) =>
    go(withMonth(focused, target, monthNumber), focus);

  const pageStart = year - (year % YEARS_PER_PAGE);

  const header = (
    title: React.ReactNode,
    onTitle: (() => void) | null,
    previous: { onClick: () => void; disabled: boolean; label: string },
    next: { onClick: () => void; disabled: boolean; label: string },
  ) => (
    <div className="flex items-center justify-between gap-2 pb-3">
      {onTitle ? (
        <button
          type="button"
          data-interactive="true"
          onClick={onTitle}
          aria-label={t("chooseMonth")}
          className="focus-ring -ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-body-md font-semibold! text-text-primary transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken"
        >
          <span aria-live="polite">{title}</span>
          <ChevronDown aria-hidden className="size-4 text-text-tertiary" />
        </button>
      ) : (
        <span
          aria-live="polite"
          className="py-1.5 text-body-md font-semibold! text-text-primary"
        >
          {title}
        </span>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          data-interactive="true"
          onClick={previous.onClick}
          disabled={previous.disabled}
          aria-label={previous.label}
          className={NAV}
        >
          <ChevronLeft aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          data-interactive="true"
          onClick={next.onClick}
          disabled={next.disabled}
          aria-label={next.label}
          className={NAV}
        >
          <ChevronRight aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );

  const footer = (
    <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-3">
      <button
        type="button"
        onClick={() => onChange(today)}
        disabled={!inRange(today)}
        className="focus-ring rounded-full border border-border-default px-3.5 py-1.5 text-body-sm font-semibold! text-text-primary transition-colors duration-[var(--fg-dur-150)] hover:border-border-strong hover:bg-bg-sunken disabled:pointer-events-none disabled:opacity-40"
      >
        {t("today")}
      </button>
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          className="focus-ring rounded-[4px] text-body-sm font-semibold text-text-secondary underline underline-offset-4 hover:text-text-primary"
        >
          {t("clear")}
        </button>
      ) : null}
    </div>
  );

  if (view === "years") {
    return (
      <div className={cn("w-[19rem]", className)}>
        {header(
          t("yearRange", {
            from: pageStart,
            to: pageStart + YEARS_PER_PAGE - 1,
          }),
          null,
          {
            onClick: () => showYear(year - YEARS_PER_PAGE),
            disabled: minYear !== undefined && pageStart <= minYear,
            label: t("previousYears"),
          },
          {
            onClick: () => showYear(year + YEARS_PER_PAGE),
            disabled:
              maxYear !== undefined &&
              pageStart + YEARS_PER_PAGE - 1 >= maxYear,
            label: t("nextYears"),
          },
        )}
        <div ref={gridRef} className="grid grid-cols-3 gap-1.5">
          {Array.from({ length: YEARS_PER_PAGE }, (_, i) => pageStart + i).map(
            (y) => {
              const disabled =
                (minYear !== undefined && y < minYear) ||
                (maxYear !== undefined && y > maxYear);
              const chosen = value.startsWith(`${y}-`);
              return (
                <button
                  key={y}
                  type="button"
                  data-interactive="true"
                  tabIndex={y === year ? 0 : -1}
                  disabled={disabled}
                  aria-pressed={chosen}
                  onClick={() => {
                    showYear(y, true);
                    switchView("months");
                  }}
                  className={cn(
                    TILE,
                    "tabular-nums",
                    chosen
                      ? "bg-brand-primary font-semibold! text-text-on-brand"
                      : "text-text-primary hover:bg-bg-sunken",
                    y === year && !chosen && "ring-1 ring-border-strong",
                  )}
                >
                  {y}
                </button>
              );
            },
          )}
        </div>
        {footer}
      </div>
    );
  }

  if (view === "months") {
    return (
      <div className={cn("w-[19rem]", className)}>
        {header(
          String(year),
          () => switchView("years"),
          {
            onClick: () => showYear(year - 1),
            disabled: minYear !== undefined && year <= minYear,
            label: t("previousYear"),
          },
          {
            onClick: () => showYear(year + 1),
            disabled: maxYear !== undefined && year >= maxYear,
            label: t("nextYear"),
          },
        )}
        <div ref={gridRef} className="grid grid-cols-3 gap-1.5">
          {MONTHS.map((m) => {
            const first = `${String(year).padStart(4, "0")}-${String(m).padStart(2, "0")}-01`;
            const disabled =
              (minMonth !== undefined && first < minMonth) ||
              (maxMonth !== undefined && first > maxMonth);
            const chosen = value.slice(0, 7) === first.slice(0, 7);
            return (
              <button
                key={m}
                type="button"
                data-interactive="true"
                tabIndex={m === monthNumber ? 0 : -1}
                disabled={disabled}
                aria-pressed={chosen}
                onClick={() => {
                  go(withMonth(focused, year, m));
                  switchView("days");
                }}
                className={cn(
                  TILE,
                  chosen
                    ? "bg-brand-primary font-semibold! text-text-on-brand"
                    : "text-text-primary hover:bg-bg-sunken",
                  m === monthNumber && !chosen && "ring-1 ring-border-strong",
                )}
              >
                {t(`monthShort.m${m}`)}
              </button>
            );
          })}
        </div>
        {footer}
      </div>
    );
  }

  return (
    <div className={cn("w-[19rem]", className)}>
      {header(
        t("monthTitle", { month: t(`monthName.m${monthNumber}`), year }),
        () => switchView("months"),
        {
          onClick: () => showMonth(-1),
          disabled: minMonth !== undefined && month <= minMonth,
          label: t("previousMonth"),
        },
        {
          onClick: () => showMonth(1),
          disabled: maxMonth !== undefined && month >= maxMonth,
          label: t("nextMonth"),
        },
      )}

      <div className="grid grid-cols-7 pb-1 text-center">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            aria-hidden
            className={cn(
              "py-1 text-meta font-semibold text-text-tertiary",
              day === "sun" && "text-gold-600 dark:text-gold-300",
            )}
          >
            {t(`weekday.${day}`)}
          </span>
        ))}
      </div>

      <div
        ref={gridRef}
        role="group"
        aria-label={t("monthTitle", {
          month: t(`monthName.m${monthNumber}`),
          year,
        })}
        onKeyDown={onDayKey}
        className="grid grid-cols-7 gap-y-1 text-center"
      >
        {monthGrid(month).map((key) => {
          if (key.slice(0, 7) !== month.slice(0, 7)) {
            return <span key={key} aria-hidden />;
          }
          const chosen = key === value;
          const isToday = key === today;
          const disabled = !inRange(key);
          return (
            <button
              key={key}
              type="button"
              data-interactive="true"
              tabIndex={key === focused ? 0 : -1}
              disabled={disabled}
              aria-pressed={chosen}
              aria-current={isToday ? "date" : undefined}
              aria-label={t("day", {
                date: `${key.slice(8, 10)}/${key.slice(5, 7)}/${key.slice(0, 4)}`,
              })}
              onClick={() => onChange(key)}
              onFocus={() => setFocused(key)}
              className={cn(
                "focus-ring relative mx-auto grid size-10 place-items-center rounded-full text-body-sm tabular-nums transition-colors duration-[var(--fg-dur-150)]",
                chosen
                  ? "bg-brand-primary font-semibold! text-text-on-brand shadow-[0_4px_12px_-4px_hsl(257_33%_24%/0.5)]"
                  : "text-text-primary hover:bg-bg-sunken",
                isToday && !chosen && "font-semibold! text-brand-accent",
                disabled && "pointer-events-none text-text-tertiary opacity-40",
              )}
            >
              {Number(key.slice(8, 10))}
              {isToday ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full",
                    chosen ? "bg-text-on-brand" : "bg-brand-accent",
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {footer}
    </div>
  );
}

function yearMonth(firstOfMonth: string): [number, number] {
  return [Number(firstOfMonth.slice(0, 4)), Number(firstOfMonth.slice(5, 7))];
}
