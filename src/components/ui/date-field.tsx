"use client";

import { Popover } from "@base-ui/react/popover";
import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import { DateCalendar } from "@/components/ui/date-calendar";
import { Input } from "@/components/ui/input";
import {
  commitFromDisplay,
  isoToDisplay,
  maskDateInput,
} from "@/lib/date-input";
import { cn } from "@/lib/utils";

interface DateFieldProps {
  /** "yyyy-MM-dd", or "" for empty — the same value a native date input has. */
  value: string;
  /** Called with a complete "yyyy-MM-dd", or "" when the field is cleared. */
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
}

/**
 * A date field that always reads dd/mm/yyyy.
 *
 * Replaces <input type="date">, whose text is formatted by the *browser's UI
 * language* — so the same Vietnamese page shows "13/09/2026" to someone on a
 * Vietnamese Chrome and "09/13/2026" to someone on an English one, with
 * nothing on screen to tell the two apart. `lang="vi"` doesn't change it.
 *
 * What the user sees and types is ours (see lib/date-input.ts). The
 * calendar button opens our own month calendar (DateCalendar) with a mouse,
 * and the phone's own date wheel on a touch screen — see the hidden native
 * input below.
 */
export function DateField({
  value,
  onChange,
  label,
  error,
  min,
  max,
  disabled,
  className,
  id,
  name,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
}: DateFieldProps) {
  const t = useTranslations("uiKit.dateField");
  const generatedId = React.useId();
  const inputId = id ?? generatedId;

  const [text, setText] = React.useState(() => isoToDisplay(value));

  // Adjusting state during render, not in an effect: when the parent changes
  // `value` underneath us (a reset, a clamp, a form load) the text has to
  // follow. React re-runs this component before touching the DOM, so there's
  // no intermediate paint showing the stale text.
  const [lastValue, setLastValue] = React.useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(isoToDisplay(value));
  }

  const handleText = (raw: string, isDeleting: boolean) => {
    const masked = maskDateInput(raw, isDeleting);
    setText(masked);

    const committed = commitFromDisplay(masked);
    // null = still mid-date; hold the previous value rather than flickering
    // through the partial years the user is typing past.
    if (committed !== null && committed !== value) {
      onChange(committed);
    }
  };

  const handleBlur = () => {
    // Whatever is on screen when focus leaves must be the value the form
    // holds — otherwise someone types "13/0" and walks away believing they
    // picked a date.
    if (commitFromDisplay(text) === null) {
      setText(isoToDisplay(value));
    }
  };

  const [open, setOpen] = React.useState(false);
  const anchorRef = React.useRef<HTMLDivElement>(null);

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <label
          htmlFor={inputId}
          className="text-body-sm font-semibold! text-text-primary"
        >
          {label}
        </label>
      ) : null}

      <div ref={anchorRef} className="relative">
        <Input
          id={inputId}
          name={name}
          value={text}
          disabled={disabled}
          // The placeholder is doing real work here: it's the only thing that
          // tells a user which of the two orders this field wants.
          placeholder={t("placeholder")}
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid ?? Boolean(error)}
          className="pr-11"
          onChange={(event) => {
            // A deletion must not have the separator immediately re-added, or
            // backspace stops at "13/09/" forever.
            const nativeEvent = event.nativeEvent as InputEvent;
            handleText(
              event.target.value,
              typeof nativeEvent.inputType === "string" &&
                nativeEvent.inputType.startsWith("delete"),
            );
          }}
          onBlur={handleBlur}
        />

        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger
            disabled={disabled}
            // The visible field is the one that carries the label, so this
            // button needs its own name for screen readers.
            aria-label={t("openPicker")}
            className={cn(
              "absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[var(--fg-radius-md)] text-text-tertiary transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus disabled:cursor-not-allowed disabled:opacity-50",
              open && "text-text-primary",
            )}
          >
            <CalendarDays className="size-4" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner
              anchor={anchorRef}
              side="bottom"
              align="start"
              sideOffset={10}
              collisionPadding={12}
              className="z-50 outline-none"
            >
              <Popover.Popup
                initialFocus={false}
                className="origin-[var(--transform-origin)] rounded-[var(--fg-radius-xl)] border border-border-subtle bg-bg-surface p-4 text-text-primary shadow-[0_12px_40px_-12px_hsl(264_40%_14%/0.35)] outline-none transition-[scale,opacity] duration-[var(--fg-dur-150)] ease-fg-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0"
              >
                <DateCalendar
                  value={value}
                  onChange={pick}
                  min={min}
                  max={max}
                />
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>

        {/* The phone's own date wheel. On a touch screen it lies over the
            calendar button and takes the tap itself: a real tap on a native
            date input always opens the OS wheel, which on a phone beats any
            grid drawn here, and iOS Safari ignores showPicker() (owner,
            16/11/2026). With a mouse it is out of the way and the button
            opens DateCalendar instead (owner, 07/12/2026). Its display
            format never shows, so the browser's locale doesn't matter. */}
        <input
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className="pointer-events-none absolute inset-y-0 right-4 w-px opacity-0 pointer-coarse:pointer-events-auto pointer-coarse:right-0 pointer-coarse:z-10 pointer-coarse:h-full pointer-coarse:w-11 pointer-coarse:cursor-pointer pointer-coarse:appearance-none"
        />
      </div>

      {error ? <p className="text-body-sm text-danger">{error}</p> : null}
    </div>
  );
}
