"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

import {
  SELECT_LIST,
  SELECT_POPUP,
  SELECT_ROW,
  SELECT_TICK,
} from "./select-popup";

export interface MenuSelectOption {
  /** "" is the "any" choice. */
  value: string;
  label: string;
}

interface MenuSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: MenuSelectOption[];
  "aria-label": string;
  disabled?: boolean;
  /** Classes for the button that shows the current choice. */
  className?: string;
  /** Lay the choices out as a grid of tiles (short values such as hours). */
  columns?: 1 | 3;
  align?: "start" | "end";
}

/**
 * A choice that opens in a floating rounded panel, drawn like DateCalendar,
 * instead of the browser's grey list (owner, 07/12/2026: the "Giờ bất kỳ"
 * menu in Tìm kiếm F). Keyboard and screen readers get a real listbox from
 * Base UI's Select.
 */
export function MenuSelect({
  value,
  onChange,
  options,
  "aria-label": ariaLabel,
  disabled,
  className,
  columns = 1,
  align = "start",
}: MenuSelectProps) {
  // Base UI shows its placeholder for null, so "" travels as null.
  const items = options.map((option) => ({
    value: option.value || null,
    label: option.label,
  }));

  return (
    <Select.Root
      items={items}
      value={value || null}
      onValueChange={(next: string | null) => onChange(next ?? "")}
      disabled={disabled}
    >
      <Select.Trigger
        data-interactive="true"
        aria-label={ariaLabel}
        className={cn(
          "focus-ring inline-flex cursor-pointer items-center gap-1 rounded-full text-left outline-none disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
      >
        <Select.Value className="truncate" />
        <Select.Icon className="shrink-0 transition-transform duration-[var(--fg-dur-150)] data-[popup-open]:rotate-180">
          <ChevronDown aria-hidden className="size-4" />
        </Select.Icon>
      </Select.Trigger>

      <Select.Portal>
        <Select.Positioner
          alignItemWithTrigger={false}
          align={align}
          sideOffset={10}
          collisionPadding={12}
          className="z-50 outline-none"
        >
          <Select.Popup
            className={cn(
              SELECT_POPUP,
              columns === 3
                ? "w-[min(17rem,var(--available-width))] p-2"
                : "w-[min(18rem,var(--available-width))]",
            )}
          >
            <Select.List
              className={cn(
                SELECT_LIST,
                columns === 3 && "grid grid-cols-3 gap-1.5",
              )}
            >
              {items.map((item) => (
                <Select.Item
                  key={item.value ?? "any"}
                  value={item.value}
                  className={cn(
                    SELECT_ROW,
                    columns === 3 &&
                      cn(
                        // Tiles, like DateCalendar's months: the chosen one
                        // filled, "any" across the row above the hours.
                        "h-11 justify-center px-2 tabular-nums data-[selected]:bg-brand-primary data-[selected]:text-text-on-brand data-[selected]:data-highlighted:bg-brand-primary",
                        item.value === null && "col-span-3",
                      ),
                  )}
                >
                  <Select.ItemText className="truncate">
                    {item.label}
                  </Select.ItemText>
                  {columns === 1 ? (
                    <Select.ItemIndicator className="ml-auto">
                      <Check aria-hidden className={SELECT_TICK} />
                    </Select.ItemIndicator>
                  ) : null}
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
