"use client";

import { useLocale } from "next-intl";
import { type KeyboardEvent, useState } from "react";

import { useDayGridFocus } from "@/hooks/use-day-grid-focus";
import {
  type AgendaItem,
  type AgendaKind,
  addDays,
  agendaKey,
  weekdayOf,
} from "@/lib/calendar/agenda";
import { moveDayByKey } from "@/lib/calendar-grid";
import { weekdayHeaders } from "@/lib/format";
import { cn } from "@/lib/utils";

import { KIND_DOT } from "./week-strip";

interface MonthGridProps {
  /** Any day in the month to draw. */
  monthOf: string;
  /** First and last (exclusive) day keys of the loaded window. */
  from: string;
  to: string;
  selected: string;
  todayKey: string;
  byDay: Map<string, AgendaItem[]>;
  /** Weekdays (0 = Sunday) the provider takes bookings on. */
  workingWeekdays: Set<number>;
  /** `viaKeyboard`: chosen with Enter/Space, or an arrow that went past
   *  the days on screen (the parent then loads that month). */
  onSelect: (dateKey: string, viaKeyboard: boolean) => void;
  /** Focus the chosen day when the grid appears: set after a keyboard move
   *  to another month, whose loading placeholder took the grid's place. */
  autoFocus?: boolean;
  /** Label for the day buttons as a whole, e.g. "Tháng 12 năm 2026". */
  label: string;
  describeDay: (dateKey: string, jobs: number) => string;
  labels: {
    allDayBusy: string;
    customJob: string;
    more: (n: number) => string;
  };
}

/** A job's label in a day cell: tinted by kind, the same colours as the
 *  dots on the phone's week strip and in the legend. */
const KIND_CHIP: Record<Exclude<AgendaKind, "BLOCK">, string> = {
  BOOKING: "border-success bg-success-bg",
  ENTRY: "border-gold-400 bg-gold-50 dark:bg-gold-900/40",
};

/**
 * The wide-screen overview: the whole month, each day a cell with its first
 * few jobs. Choosing a day fills the panel beside it. Not shown on a phone,
 * where the week strip does this job (see week-strip.tsx for why).
 *
 * Drawn in the same hand as DateCalendar (owner, 07/12/2026: "đồng bộ"):
 * Monday-first weekday initials with Sunday in the accent, today's number
 * in the accent with a dot under it, the chosen day's number filled. Each
 * day is its own rounded tile rather than a box in a ruled table.
 *
 * The days are one tab stop (a roving tabindex, starting on the chosen day):
 * arrows move a day or a week, Home and End to the week's ends, Page Up and
 * Page Down a month, Enter or Space chooses. Moving past the weeks on screen
 * chooses that day, which turns the page to its month.
 */
export function MonthGrid({
  monthOf,
  from,
  to,
  selected,
  todayKey,
  byDay,
  workingWeekdays,
  onSelect,
  autoFocus = false,
  label,
  describeDay,
  labels,
}: MonthGridProps) {
  const headers = weekdayHeaders(useLocale());
  const days: string[] = [];
  for (let day = from; day < to; day = addDays(day, 1)) days.push(day);
  const month = monthOf.slice(0, 7);

  // Where the arrows have moved focus to, remembered against the day that
  // was chosen then: choosing another day (here or with the buttons above)
  // puts the tab stop back on the chosen day.
  const [roving, setRoving] = useState({ selected, day: selected });
  const inWindow = (day: string) => day >= from && day < to;
  const tabStop =
    roving.selected === selected && inWindow(roving.day)
      ? roving.day
      : selected;
  const { gridRef, requestFocus } = useDayGridFocus(autoFocus);

  const onDayKey = (event: KeyboardEvent) => {
    const current = (event.target as HTMLElement).dataset.date;
    if (!current) return;
    const target = moveDayByKey(current, event.key, event.shiftKey);
    if (!target) return;
    event.preventDefault();
    if (inWindow(target)) {
      setRoving({ selected, day: target });
      requestFocus();
    } else {
      onSelect(target, true);
    }
  };

  return (
    <div className="rounded-[var(--fg-radius-xl)] border border-border-subtle bg-surface-card p-2 shadow-[0_6px_24px_-12px_hsl(264_40%_14%/0.18)]">
      <div className="grid grid-cols-7 pb-1">
        {headers.map((label, index) => (
          <div
            key={label}
            className={cn(
              "py-2 text-center text-meta font-semibold text-text-tertiary",
              index === 6 && "text-gold-600 dark:text-gold-300",
            )}
          >
            {label}
          </div>
        ))}
      </div>
      <div
        ref={gridRef}
        role="group"
        aria-label={label}
        onKeyDown={onDayKey}
        className="grid grid-cols-7 gap-1"
      >
        {days.map((dateKey) => {
          const items = byDay.get(dateKey) ?? [];
          const jobs = items.filter((item) => item.kind !== "BLOCK");
          const wholeDayBlock = items.some(
            (item) => item.kind === "BLOCK" && !item.startTime,
          );
          const outside = dateKey.slice(0, 7) !== month;
          const closed = !workingWeekdays.has(weekdayOf(dateKey));
          const isSelected = dateKey === selected;
          const isToday = dateKey === todayKey;
          const isPast = dateKey < todayKey;
          return (
            <button
              key={dateKey}
              type="button"
              data-interactive="true"
              data-date={dateKey}
              tabIndex={dateKey === tabStop ? 0 : -1}
              aria-pressed={isSelected}
              aria-current={isToday ? "date" : undefined}
              aria-label={describeDay(dateKey, jobs.length)}
              // detail is 0 for a click made with Enter or Space.
              onClick={(event) => onSelect(dateKey, event.detail === 0)}
              onFocus={() => setRoving({ selected, day: dateKey })}
              className={cn(
                "flex min-h-[108px] min-w-0 flex-col gap-1 rounded-[var(--fg-radius-md)] p-1.5 text-left transition-colors duration-[var(--fg-dur-150)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus",
                isSelected
                  ? "bg-brand-primary/[0.05] ring-2 ring-brand-primary/40 ring-inset dark:bg-white/[0.06] dark:ring-text-primary/40"
                  : wholeDayBlock
                    ? "bg-bg-sunken hover:bg-bg-sunken/70"
                    : closed && !outside
                      ? "bg-warning-bg/50 hover:bg-bg-sunken"
                      : "hover:bg-bg-sunken",
                outside && "opacity-45",
              )}
            >
              <span className="flex items-center justify-between">
                <span
                  className={cn(
                    "relative grid size-7 place-items-center rounded-full text-body-sm font-semibold! tabular-nums",
                    isSelected
                      ? "bg-brand-primary text-text-on-brand"
                      : isToday
                        ? "bg-brand-accent/12 text-brand-accent"
                        : isPast
                          ? "text-text-tertiary"
                          : "text-text-primary",
                  )}
                >
                  {Number(dateKey.slice(8, 10))}
                  {isToday ? (
                    <span
                      aria-hidden
                      className="absolute -bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-brand-accent"
                    />
                  ) : null}
                </span>
                {wholeDayBlock ? (
                  <span
                    aria-hidden
                    className={cn(
                      "mr-1 h-1 w-3.5 rounded-full",
                      KIND_DOT.BLOCK,
                    )}
                  />
                ) : null}
              </span>
              {wholeDayBlock ? (
                <span className="truncate px-1 text-meta text-text-tertiary">
                  {labels.allDayBusy}
                </span>
              ) : null}
              {jobs.slice(0, 3).map((item) => (
                // Two lines, time over name: a column is about 95px beside
                // the day panel, and on one line the name was cut to its
                // first letter.
                <span
                  key={agendaKey(item)}
                  className={cn(
                    "flex min-w-0 flex-col rounded-[6px] border-l-[3px] px-1.5 py-1 text-meta leading-tight text-text-primary",
                    KIND_CHIP[item.kind as Exclude<AgendaKind, "BLOCK">],
                  )}
                >
                  <span className="font-semibold! tabular-nums">
                    {item.startTime}
                  </span>
                  <span className="truncate text-text-secondary">
                    {item.customerName ?? (item.title || labels.customJob)}
                  </span>
                </span>
              ))}
              {jobs.length > 3 ? (
                <span className="px-1 text-meta font-semibold text-text-tertiary">
                  {labels.more(jobs.length - 3)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
