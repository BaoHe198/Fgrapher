"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { useSharedFilterParams } from "@/components/filters/filter-params-provider";
import { ProvincePicker } from "@/components/home/search-pickers";
import { DateField } from "@/components/ui/date-field";
import { MenuSelect } from "@/components/ui/menu-select";
import { cn } from "@/lib/utils";
import { vietnamDateKey } from "@/lib/vietnam/date";

// Hours a shoot can start at in the pill, 06:00-18:00. A start time asks for
// a two-hour window, the usual length of one session; the filter drawer
// still offers any from-to window.
const START_HOURS = ["06:00", "08:00", "10:00", "14:00", "16:00", "18:00"];
const WINDOW_HOURS = 2;

function endOf(start: string) {
  const hour = Math.min(21, Number(start.slice(0, 2)) + WINDOW_HOURS);
  return `${String(hour).padStart(2, "0")}:00`;
}

// Tìm kiếm F v2's search pill: where and when, then Tìm. Province is the
// real registry passed in by the page, never a list in code. Writes through
// the page's single filter controller, so the drawer and chips stay in step.
export function BrowseSearchPill({
  provinces,
}: {
  provinces: { code: string; name: string }[];
}) {
  const t = useTranslations("publicPages.browseV2.pill");
  const { params, navigate } = useSharedFilterParams();
  const urlCity = params.get("city") ?? "";
  const urlDate = params.get("date") ?? "";
  const urlFrom = params.get("from") ?? "";
  const [city, setCity] = useState(urlCity);
  const [date, setDate] = useState(urlDate);
  const [from, setFrom] = useState(urlFrom);
  // The fields are a draft until Tìm is pressed, so they keep their own
  // state — but they were filled from the address once and never again.
  // After "Xoá bộ lọc", the Back button, or a province picked in the filter
  // column, the pill went on showing the old place and date over results
  // that were no longer filtered by them, and the next press of Tìm put
  // them back (02/12/2026). When the address's own where/when moves, the
  // draft follows it; a draft in progress survives any other filter.
  const urlKey = `${urlCity}|${urlDate}|${urlFrom}`;
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
  if (urlKey !== seenUrlKey) {
    setSeenUrlKey(urlKey);
    setCity(urlCity);
    setDate(urlDate);
    setFrom(urlFrom);
  }
  // A start hour set in the filter drawer need not be one of the pill's.
  const startHours =
    from && !START_HOURS.includes(from)
      ? [...START_HOURS, from].sort()
      : START_HOURS;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate((next) => {
      for (const [key, value] of [
        ["city", city],
        ["date", date],
        ["from", date && from ? from : ""],
        // Only a start hour chosen here asks for the two-hour window; one
        // left as the drawer set it keeps the drawer's own end.
        [
          "to",
          date && from
            ? from === urlFrom
              ? (params.get("to") ?? endOf(from))
              : endOf(from)
            : "",
        ],
      ] as const) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      if (city !== urlCity) next.delete("ward");
      next.delete("page");
    });
  };

  // Drawn exactly like the home page's search (owner, 07/12/2026: the
  // sizes and the order here "chưa hợp lý"): a small dark label over a
  // softer value in every segment, the same province picker, and the hour
  // in a segment of its own instead of a second control squeezed
  // in beside the date.
  const field =
    "flex min-w-0 flex-1 flex-col gap-0.5 rounded-full px-6 py-1.5 text-left transition-colors duration-[var(--fg-dur-150)] hover:bg-bg-sunken focus-within:bg-bg-sunken has-[[data-popup-open]]:bg-bg-sunken max-md:rounded-[var(--fg-radius-lg)] max-md:px-4 max-md:py-2";
  const label = "text-meta font-semibold! text-text-primary";
  const divider = (
    <span aria-hidden className="h-8 w-px bg-border-subtle max-md:hidden" />
  );

  return (
    <form
      role="search"
      aria-label={t("label")}
      onSubmit={submit}
      className="mx-auto flex w-full max-w-[850px] items-center gap-1 rounded-full border border-border-subtle bg-bg-surface p-1.5 shadow-[0_6px_24px_-8px_hsl(264_40%_14%/0.25)] max-md:flex-col max-md:items-stretch max-md:rounded-[var(--fg-radius-xl)] max-md:p-2"
    >
      <ProvincePicker provinces={provinces} value={city} onChange={setCity} />
      {divider}
      <div className={field}>
        <span className={label}>{t("date")}</span>
        <DateField
          aria-label={t("date")}
          value={date}
          min={vietnamDateKey()}
          onChange={(next) => {
            setDate(next);
            if (!next) setFrom("");
          }}
          className="[&_input]:h-auto [&_input]:rounded-none [&_input]:border-0 [&_input]:bg-transparent [&_input]:px-0 [&_input]:py-0 [&_input]:text-body-sm [&_input]:text-text-secondary [&_input]:shadow-none [&_input]:focus-visible:ring-0 [&_input]:focus-visible:outline-none"
        />
      </div>
      {divider}
      <div
        className={cn(field, "md:max-w-44", !date && "hover:bg-transparent")}
      >
        <span className={cn(label, !date && "text-text-tertiary")}>
          {t("time")}
        </span>
        <MenuSelect
          aria-label={t("time")}
          value={from}
          onChange={setFrom}
          disabled={!date}
          columns={3}
          align="end"
          options={[
            { value: "", label: t("anyTime") },
            ...startHours.map((hour) => ({ value: hour, label: hour })),
          ]}
          className="w-full justify-between text-body-sm text-text-secondary focus-visible:outline-none"
        />
      </div>
      <button
        type="submit"
        aria-label={t("submit")}
        className="focus-ring flex size-12 shrink-0 items-center justify-center gap-2 rounded-full bg-gold-400 text-white transition-[background-color,transform] duration-[var(--fg-dur-150)] hover:bg-gold-500 active:scale-95 max-md:h-12 max-md:w-full"
      >
        <Search aria-hidden className="size-5" />
        <span className="font-semibold uppercase tracking-[0.04em] md:sr-only">
          {t("submit")}
        </span>
      </button>
    </form>
  );
}
