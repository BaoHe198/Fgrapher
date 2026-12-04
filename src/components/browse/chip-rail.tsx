"use client";

import { ChevronRight } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

/** How a rail sizes its items' icons. Both rails sit on the page colour, not
 *  on a card, and the icon is told so (see .fg-icon in globals.css). */
export const RAIL_ICON = "size-8 [--fg-icon-bg:var(--bg-page)]";

export interface ChipRailItem {
  value: string;
  label: string;
  /** A motion icon (components/icons/). When the items carry one, the rail
   *  is drawn as tabs: the icon over its label. */
  icon?: ReactNode;
}

// A row of single-choice 44px chips that scrolls sideways (Core MVP pass,
// 02/10/2026). When it can scroll, a fade and a 44px arrow on the right say
// so; once scrolled, a fade appears on the left too; at the end the arrow
// goes. Shared by Tìm kiếm F's and Bản đồ F's role rails.
//
// Both of those now give every item an icon (owner, 04/12/2026), and a rail
// with icons is a row of tabs instead: the icon over its label, the chosen
// one marked by a line under it, as on the home page's service tabs. It is
// about 24px taller than the chips were. The icon of the chosen tab moves
// once, and so does one a mouse comes over.
export function ChipRail({
  items,
  value,
  onPick,
  label,
  moreLabel,
  className,
}: {
  items: ChipRailItem[];
  value: string;
  onPick: (value: string) => void;
  /** The group's accessible name. */
  label: string;
  /** The scroll arrow's accessible name. */
  moreLabel: string;
  className?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const tabs = items.some((item) => item.icon);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdges((prev) =>
      prev.left === left && prev.right === right ? prev : { left, right },
    );
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const more = () => {
    const el = scroller.current;
    if (!el) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: Math.round(el.clientWidth * 0.6),
      behavior: reduced ? "auto" : "smooth",
    });
  };

  return (
    <div className={cn("relative min-w-0", className)}>
      <div
        ref={scroller}
        role="group"
        aria-label={label}
        onScroll={measure}
        className={cn(
          "flex snap-x overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          tabs ? "gap-1" : "gap-2",
        )}
      >
        {items.map((item) => {
          const on = item.value === value;
          if (tabs) {
            return (
              <button
                key={item.value || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => onPick(item.value)}
                className={cn(
                  "group/tab focus-ring fg-icon-hover flex min-w-[72px] shrink-0 snap-start flex-col items-center gap-1 rounded-[var(--fg-radius-md)] px-2.5 pt-1.5 text-[13px] leading-[18px] font-semibold whitespace-nowrap transition-colors duration-[var(--fg-dur-150)]",
                  on
                    ? "fg-icon-on text-text-primary"
                    : "text-text-secondary hover:text-text-primary",
                )}
              >
                <span
                  className={cn(
                    "transition-opacity duration-[var(--fg-dur-150)]",
                    !on && "opacity-70 group-hover/tab:opacity-100",
                  )}
                >
                  {item.icon}
                </span>
                {item.label}
                <span
                  aria-hidden
                  className={cn(
                    "h-0.5 w-full rounded-full bg-text-primary transition-opacity duration-[var(--fg-dur-150)]",
                    on ? "opacity-100" : "opacity-0 group-hover/tab:opacity-25",
                  )}
                />
              </button>
            );
          }
          return (
            <button
              key={item.value || "all"}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(item.value)}
              className={cn(
                "focus-ring min-h-11 shrink-0 snap-start rounded-full border px-4 text-body-sm font-semibold whitespace-nowrap transition-colors duration-[var(--fg-dur-150)]",
                on
                  ? "border-brand-primary bg-brand-primary text-text-on-brand"
                  : "border-border-default bg-bg-surface text-text-primary hover:border-border-strong",
              )}
            >
              {item.label}
            </button>
          );
        })}
        {edges.right || edges.left ? (
          <span aria-hidden className="w-10 shrink-0" />
        ) : null}
      </div>
      {edges.left ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-linear-to-r from-bg-page from-20% to-transparent"
        />
      ) : null}
      {edges.right ? (
        <span className="pointer-events-none absolute inset-y-0 right-0 flex w-[84px] items-center justify-end bg-linear-to-l from-bg-page from-50% to-transparent pr-0.5">
          <button
            type="button"
            onClick={more}
            aria-label={moreLabel}
            className="focus-ring pointer-events-auto grid size-11 place-items-center rounded-full border border-border-default bg-bg-surface text-text-primary shadow-[var(--shadow-sm)]"
          >
            <ChevronRight aria-hidden className="size-4" />
          </button>
        </span>
      ) : null}
    </div>
  );
}
