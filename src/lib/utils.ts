import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

import { type DateLocale, formatDate, formatVND } from "@/lib/format";

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

// Fgrapher brand tokens (docs/design-reference/design-tokens.md) reuse the
// "text-" prefix for two different things: color utilities (text-brand-primary,
// text-text-primary, text-green-500, ...) and the @utility typography classes
// (text-heading-sm, text-body-md, ...). tailwind-merge's default config can't
// tell those apart from each other — it silently drops one whenever both are
// used together via cn() (confirmed: `cn("text-heading-sm", "text-text-primary")`
// only kept the last of the two). Teaching it about both groups here fixes
// that without weakening real conflict detection (two sizes, or two colors,
// still correctly resolve to the last one).
const FONT_SIZE_UTILITIES = [
  "text-display-2xl",
  "text-display-xl",
  "text-display-lg",
  "text-display-md",
  "text-display-sm",
  "text-heading-xl",
  "text-heading-lg",
  "text-heading-md",
  "text-heading-sm",
  "text-body-lg",
  "text-body-md",
  "text-body-sm",
  "text-caption",
  "text-caption-upper",
  // Missing until 18/11/2026: unknown to the list, tailwind-merge took it for
  // a colour and dropped the colour before it, so every size="sm" Button
  // lost its label colour (primary in dark mode read white on white).
  "text-meta",
];

const TEXT_COLOR_NAMES = [
  "green",
  "gold",
  "neutral",
  "brand-primary",
  "brand-accent",
  "bg-page",
  "bg-surface",
  "bg-sunken",
  "bg-inverse",
  "surface-card",
  "text-primary",
  "text-secondary",
  "text-tertiary",
  "text-on-brand",
  "text-link",
  "border-subtle",
  "border-default",
  "border-strong",
  "border-focus",
  "success",
  "success-bg",
  "warning",
  "warning-bg",
  "danger",
  "danger-bg",
  "info",
  "info-bg",
];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": FONT_SIZE_UTILITIES,
      "text-color": [
        (value: string) =>
          TEXT_COLOR_NAMES.some(
            (name) => value === name || value.startsWith(`${name}-`),
          ),
      ],
    },
  },
});

// JSON.stringify never escapes "<", so structured data built from any
// user-submitted text (display name, bio, product name/description, ...)
// and injected via dangerouslySetInnerHTML can be broken out of its
// <script type="application/ld+json"> tag with a literal "</script>",
// letting an attacker-controlled <script> run on the page — the classic
// JSON-LD XSS pattern. < is semantically identical JSON but can't
// close an HTML tag. Use this for every dangerouslySetInnerHTML JSON-LD
// block instead of calling JSON.stringify directly.
export function jsonLdScriptProps(data: unknown) {
  return {
    type: "application/ld+json",
    dangerouslySetInnerHTML: {
      __html: JSON.stringify(data).replace(/</g, "\\u003c"),
    },
  } as const;
}

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// `currency` is kept only for call-site compatibility (every Prisma model
// with a currency column defaults to "VND" and CLAUDE.md scopes this MVP to
// Vietnam only, so there's never a real non-VND amount to format) — prefer
// calling formatVND directly from lib/format.ts in new code.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept for signature compatibility, see comment above
export function formatCurrency(amount: number, _currency = "VND") {
  return formatVND(amount);
}

/** Formats optional request budgets without inventing a zero-value bound. */
export function formatBudgetRange(
  minimum: number | null | undefined,
  maximum: number | null | undefined,
) {
  if (minimum != null && maximum != null) {
    return `${formatCurrency(minimum)} – ${formatCurrency(maximum)}`;
  }
  if (minimum != null) return `${formatCurrency(minimum)}+`;
  if (maximum != null) return `≤ ${formatCurrency(maximum)}`;
  return null;
}

// Converts a JS Date.getUTCDay() value (0=Sunday..6=Saturday) into a
// Monday-first grid column (Monday=0..Sunday=6) — see WEEK_STARTS_ON's
// comment in lib/constants for why the stored numbering itself never
// changes, only display order.
export function mondayFirstColumn(dayOfWeek: number) {
  return (dayOfWeek + 6) % 7;
}

// Prompt G5, VIỆC 1 — "hiện chữ cái đầu tên trên nền màu sinh theo tên
// (mỗi người một màu ổn định)". Only green/gold exist as brand hues
// (docs/design-reference/design-tokens.md), so variety comes from cycling
// shades within those two scales rather than introducing off-brand colors.
const AVATAR_FALLBACK_COLORS = [
  "bg-green-500",
  "bg-gold-500",
  "bg-green-700",
  "bg-gold-700",
  "bg-green-400",
  "bg-gold-300",
] as const;

export function avatarFallbackColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_FALLBACK_COLORS[Math.abs(hash) % AVATAR_FALLBACK_COLORS.length];
}

// "5 phút trước" (vi) / "5 minutes ago" (en). Vietnamese keeps its own
// wording ("vừa xong" has no Intl equivalent); English takes Intl's, so no
// English sentence lives in code. Past a week both fall back to the date.
export function formatRelativeTime(
  value: Date | string,
  locale: DateLocale = "vi",
) {
  const date = value instanceof Date ? value : new Date(value);
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.round(diffMs / 60_000);
  const diffHours = Math.round(diffMinutes / 60);
  const diffDays = Math.round(diffHours / 24);

  if (locale.toLowerCase().startsWith("en")) {
    const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    if (diffMinutes < 1) return rtf.format(0, "second");
    if (diffMinutes < 60) return rtf.format(-diffMinutes, "minute");
    if (diffHours < 24) return rtf.format(-diffHours, "hour");
    if (diffDays < 7) return rtf.format(-diffDays, "day");
    return formatDate(date, locale);
  }

  if (diffMinutes < 1) return "vừa xong";
  if (diffMinutes < 60) return `${diffMinutes} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays < 7) return `${diffDays} ngày trước`;
  return formatDate(date);
}
