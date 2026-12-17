"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";

import { useDayGridFocus } from "@/hooks/use-day-grid-focus";
import {
  clampDay,
  dayLabel,
  monthGrid,
  monthStart,
  moveDayByKey,
  shiftMonth,
} from "@/lib/calendar-grid";
import { cn } from "@/lib/utils";

interface MultiDateCalendarProps {
  /** Chosen days, "yyyy-MM-dd". */
  value: string[];
  onChange: (value: string[]) => void;
  /** First day that can be chosen, "yyyy-MM-dd" (today, Vietnam time). */
  min: string;
  /** Most days that can be chosen at once. */
  maxCount: number;
  label?: string;
  className?: string;
}

/**
 * A month calendar where several days can be picked (Bản đồ F: "free on any
 * of these days"). The native date input picks one day only, so this is
 * drawn by hand: press a day to add it, press it again to take it out.
 *
 * The days are one tab stop (a roving tabindex): arrows move a day or a
 * week, Home and End to the week's ends, Page Up and Page Down a month, and
 * Enter or Space adds or takes out the day in focus. Moving past the month on
 * screen turns the page; days before `min` are never reached. Once
 * `maxCount` days are chosen the rest stay focusable, so the keyboard can
 * still cross them to a chosen day, but pressing them does nothing.
 */
export function MultiDateCalendar({
  value,
  onChange,
  min,
  maxCount,
  label,
  className,
}: MultiDateCalendarProps) {
  const t = useTranslations("uiKit.multiDate");
  const locale = useLocale();
  const labelId = React.useId();
  const [month, setMonth] = React.useState(() => monthStart(value[0] ?? min));
  const [focused, setFocused] = React.useState<string | null>(null);
  const { gridRef, requestFocus } = useDayGridFocus();
  const selected = new Set(value);
  const full = value.length >= maxCount;
  const [year, monthNumber] = month.split("-").map(Number);
  const inMonth = month.slice(0, 7);
  const canGoBack = month > monthStart(min);
  // The one day Tab lands on: the last one focused if it is on this page,
  // else the first chosen day here, else the first day that can be chosen.
  const tabStop = [focused, ...value, min, month].find(
    (key): key is string => !!key && key.slice(0, 7) === inMonth && key >= min,
  );

  const onDayKey = (event: React.KeyboardEvent) => {
    const from = (event.target as HTMLElement).dataset.date;
    if (!from) return;
    const target = moveDayByKey(from, event.key, event.shiftKey);
    if (!target) return;
    event.preventDefault();
    const next = clampDay(target, min);
    setFocused(next);
    setMonth(monthStart(next));
    requestFocus();
  };

  const toggle = (key: string) => {
    if (selected.has(key)) {
      onChange(value.filter((day) => day !== key));
    } else if (!full) {
      onChange([...value, key].sort());
    }
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {label ? (
        <span
          id={labelId}
          className="text-body-sm font-semibold! text-text-primary"
        >
          {label}
        </span>
      ) : null}
      <div className="rounded-[var(--fg-radius-md)] border border-border-default bg-bg-surface p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            data-interactive="true"
            onClick={() => setMonth(shiftMonth(month, -1))}
            disabled={!canGoBack}
            aria-label={t("previousMonth")}
            className="focus-ring grid size-9 place-items-center rounded-full text-text-secondary hover:bg-bg-sunken hover:text-text-primary disabled:pointer-events-none disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span
            aria-live="polite"
            className="text-body-md font-semibold! text-text-primary"
          >
            {t("month", { month: monthNumber, year })}
          </span>
          <button
            type="button"
            data-interactive="true"
            onClick={() => setMonth(shiftMonth(month, 1))}
            aria-label={t("nextMonth")}
            className="focus-ring grid size-9 place-items-center rounded-full text-text-secondary hover:bg-bg-sunken hover:text-text-primary"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div
          ref={gridRef}
          role="group"
          aria-labelledby={label ? labelId : undefined}
          onKeyDown={onDayKey}
          className="grid grid-cols-7 gap-1 text-center"
        >
          {(["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map(
            (day) => (
              <span
                key={day}
                aria-hidden
                className="py-1 text-meta font-semibold text-text-tertiary"
              >
                {t(`weekday.${day}`)}
              </span>
            ),
          )}
          {monthGrid(month).map((key) => {
            const outside = key.slice(0, 7) !== inMonth;
            const past = key < min;
            const on = selected.has(key);
            const locked = full && !on;
            if (outside) return <span key={key} aria-hidden />;
            return (
              <button
                key={key}
                type="button"
                data-interactive="true"
                data-date={key}
                tabIndex={key === tabStop ? 0 : -1}
                aria-pressed={on}
                aria-label={dayLabel(key, locale)}
                // Past days are out of reach; a day locked by the limit only
                // says so, so the arrows can still pass over it.
                disabled={past}
                aria-disabled={locked || undefined}
                onClick={() => {
                  if (!locked) toggle(key);
                }}
                onFocus={() => setFocused(key)}
                className={cn(
                  "focus-ring grid h-10 place-items-center rounded-full text-body-sm tabular-nums transition-colors duration-[var(--fg-dur-150)]",
                  on
                    ? "bg-brand-primary font-semibold! text-text-on-brand"
                    : "text-text-primary hover:bg-bg-sunken",
                  (past || locked) &&
                    "pointer-events-none text-text-tertiary opacity-40",
                )}
              >
                {Number(key.slice(8, 10))}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 text-body-sm text-text-secondary">
        <span aria-live="polite">
          {value.length === 0
            ? t("none")
            : full
              ? t("full", { count: maxCount })
              : t("count", { count: value.length })}
        </span>
        {value.length > 0 ? (
          <button
            type="button"
            onClick={() => onChange([])}
            className="focus-ring rounded-[4px] font-semibold text-text-primary underline underline-offset-4"
          >
            {t("clear")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
