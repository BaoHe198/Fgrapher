// The floating panel every drop-down opens (NativeSelect, MenuSelect), drawn
// like DateCalendar's (owner, 07/12/2026: "kiểm tra lại toàn bộ drop down,
// làm lại cho đẹp hơn"): a rounded white panel with a soft shadow, rows that
// tint on hover, the chosen row in bold with a tick.

export const SELECT_POPUP =
  "origin-[var(--transform-origin)] rounded-[var(--fg-radius-xl)] border border-border-subtle bg-bg-surface p-1.5 text-text-primary shadow-[0_12px_40px_-12px_hsl(264_40%_14%/0.35)] outline-none transition-[scale,opacity] duration-[var(--fg-dur-150)] ease-fg-out data-ending-style:scale-[0.97] data-ending-style:opacity-0 data-starting-style:scale-[0.97] data-starting-style:opacity-0";

export const SELECT_LIST =
  "max-h-[min(22rem,var(--available-height))] scroll-py-1.5 overflow-y-auto overscroll-contain";

export const SELECT_ROW =
  "flex min-h-10 cursor-pointer items-center gap-2 rounded-[var(--fg-radius-md)] px-3 py-2 text-body-sm text-text-primary outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-highlighted:bg-bg-sunken data-[selected]:font-semibold!";

export const SELECT_TICK = "ml-auto size-4 shrink-0 text-brand-accent";
