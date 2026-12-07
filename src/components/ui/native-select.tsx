"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDownIcon } from "lucide-react";
import * as React from "react";

import { cn } from "@/lib/utils";

import { fieldControlClass } from "./field-control";
import { RequiredMark } from "./input";
import {
  SELECT_LIST,
  SELECT_POPUP,
  SELECT_ROW,
  SELECT_TICK,
} from "./select-popup";

type NativeSelectOption =
  string | { value: string; label: string; disabled?: boolean };

interface NativeSelectProps extends Omit<
  React.ComponentProps<"select">,
  "value" | "onChange" | "defaultValue"
> {
  label?: string;
  error?: string;
  /** Asterisk on the label + aria-required; see Input's requiredMark. */
  requiredMark?: boolean;
  options: NativeSelectOption[];
  value?: string;
  /** For a form that is not controlled, e.g. a GET filter form. */
  defaultValue?: string;
  onChange?: (value: string) => void;
}

/**
 * A choice from a list. With a mouse it opens our own floating panel (see
 * select-popup.ts) instead of the browser's grey list, which looked foreign
 * on every page it appeared (owner, 07/12/2026). On a touch screen a native
 * <select> lies over the field and takes the tap, so a phone still gets its
 * own picker wheel, the easiest way to choose there; the same element
 * carries `name` for forms that submit without script.
 *
 * The name stays NativeSelect: some 35 screens import it.
 */
function NativeSelect({
  className,
  label,
  error,
  requiredMark,
  options,
  value: controlled,
  defaultValue,
  onChange,
  id,
  disabled,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  ...props
}: NativeSelectProps) {
  const generatedId = React.useId();
  const triggerId = id ?? generatedId;
  const [own, setOwn] = React.useState(defaultValue ?? "");
  const value = controlled ?? own;
  const choose = (next: string) => {
    if (controlled === undefined) setOwn(next);
    onChange?.(next);
  };

  const list = options.map((option) =>
    typeof option === "string" ? { value: option, label: option } : option,
  );
  // Base UI's Select reads null as "nothing chosen"; "" is a real choice
  // here ("Mọi tỉnh/thành"), so it travels as null and back.
  const items = list.map((option) => ({
    value: option.value === "" ? null : option.value,
    label: option.label,
  }));
  const invalid = ariaInvalid ?? Boolean(error);

  const select = (
    <div className="relative">
      <Select.Root
        items={items}
        value={value === "" ? null : value}
        onValueChange={(next: string | null) => choose(next ?? "")}
        disabled={disabled}
      >
        <Select.Trigger
          id={triggerId}
          data-interactive="true"
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          aria-required={requiredMark || undefined}
          className={cn(
            fieldControlClass,
            "flex cursor-pointer items-center pr-10 text-left hover:bg-bg-sunken data-[popup-open]:border-border-focus",
            className,
          )}
        >
          <Select.Value className="min-w-0 flex-1 truncate" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            alignItemWithTrigger={false}
            align="start"
            sideOffset={8}
            collisionPadding={12}
            className="z-50 outline-none"
          >
            <Select.Popup
              className={cn(
                SELECT_POPUP,
                "max-w-[var(--available-width)] min-w-[max(var(--anchor-width),12rem)]",
              )}
            >
              <Select.List className={SELECT_LIST}>
                {list.map((option, index) => (
                  <Select.Item
                    key={option.value}
                    value={items[index].value}
                    disabled={option.disabled}
                    className={SELECT_ROW}
                  >
                    <Select.ItemText className="min-w-0 flex-1">
                      {option.label}
                    </Select.ItemText>
                    <Select.ItemIndicator>
                      <Check aria-hidden className={SELECT_TICK} />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>

      <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-text-tertiary" />

      {/* The phone's own picker, and the value a plain form submits. Out of
          the way of a mouse and the keyboard; over the field on a touch
          screen. */}
      <select
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        disabled={disabled}
        onChange={(event) => choose(event.target.value)}
        className="pointer-events-none absolute inset-0 size-full cursor-pointer appearance-none opacity-0 pointer-coarse:pointer-events-auto"
        {...props}
      >
        {list.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );

  if (!label && !error) return select;

  return (
    <div className="flex flex-col gap-1.5">
      {label ? (
        <label
          htmlFor={triggerId}
          className="text-body-sm font-semibold! text-text-primary"
        >
          {label}
          {requiredMark ? <RequiredMark /> : null}
        </label>
      ) : null}
      {select}
      {error ? <p className="text-body-sm text-danger">{error}</p> : null}
    </div>
  );
}

export { NativeSelect };
