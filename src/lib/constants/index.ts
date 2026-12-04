import type { ExperienceLevel, ProfileCategory, Role } from "@prisma/client";

// Prompt F4 — the app's full z-index stacking order, gathered from every
// existing z-* Tailwind class in src/ at the time this was written:
//   0-10   → in-flow decorative layers (calendar cell rings, avatar badges)
//   Z_INDEX.stickyBanner (10) → past-due billing banner
//   Z_INDEX.stickyHeader (20) → the site header (web-nav.tsx)
//   Z_INDEX.messagingPanel (30) → the global floating messages popup below
//   Z_INDEX.overlay (50) → Dialog/Sheet/DropdownMenu/Select/media lightbox
//     (all portalled Base UI primitives — they already stack correctly
//     relative to EACH OTHER by portal/open order, so they intentionally
//     share one tier rather than being individually renumbered here)
//   Z_INDEX.toast (~1000, computed as 1000 - index) → src/components/ui/toast.tsx
// Existing components still hardcode their own Tailwind z-* class (Tailwind
// utility classes can't reference a JS constant without a broader
// CSS-variable refactor of every one of those files) — this object is the
// documented source of truth new code should match, and what the
// messaging panel below actually uses.
export const Z_INDEX = {
  stickyBanner: 10,
  stickyHeader: 20,
  messagingPanel: 30,
  overlay: 50,
} as const;

// Bump this whenever the privacy/data-processing policy text changes —
// every ConsentRecord stores the version that was current when it was
// created, so consent history stays interpretable ("they agreed to v1,
// which said X; the policy now says Y"). See services/compliance.ts.
//
// v2 (04/12/2026): the privacy page gained section 12, the "Đã xem gần
// đây" list kept in the visitor's browser.
export const CURRENT_POLICY_VERSION = "2026-12-04-v2";

// Deadline shown on /admin/compliance's DataRequest queue — computed as
// requestedAt + this many days, not stored on the row itself.
export const DATA_REQUEST_SLA_DAYS = 30;

// Minimum lead time for a booking request. Used both to reject a
// too-soon createBooking call server-side (services/bookings.ts) and to
// mark a slot unavailable in the first place (services/availability.ts) —
// previously each file defined its own identical `const
// MIN_NOTICE_HOURS = 24`, plus a third hardcoded copy
// (`dashboard/bookings/[id]/page.tsx`'s within-24h cancellation warning)
// that carried the same number with no shared source.
export const MIN_NOTICE_HOURS = 24;

/**
 * The week a new provider starts with (owner, 16/11/2026): every day,
 * 08:00-20:00. Here rather than in services/resource-calendar.ts so the
 * hours editor in the browser can show the same default the server writes
 * — it used to carry its own 09:00-17:00.
 */
export const DEFAULT_WEEKLY_HOURS = { startTime: "08:00", endTime: "20:00" };

// CLAUDE.md rule 7 — ID document images auto-delete after 90 days,
// regardless of whether the verification was approved, rejected, or never
// reviewed at all. Set on UserRole.purgeAfter at both submission time
// (services/verification.ts's submitVerification, covering the
// never-reviewed case) and review time (services/admin.ts's
// reviewVerification, both branches — approval resets the clock rather
// than purging a just-verified provider's documents immediately).
export const KYC_PURGE_AFTER_DAYS = 90;

// Preset options shown on /admin/verifications' reject flow — the admin
// picks one (plus an optional free-text note), combined client-side into
// the single string stored in UserRole.verificationRejectedReason.
export const KYC_REJECTION_REASONS = [
  "Ảnh mờ hoặc không đọc được",
  "Giấy tờ hết hạn",
  "Thông tin không khớp với hồ sơ",
  "Ảnh selfie không cầm giấy tờ rõ ràng",
  "Nghi ngờ ảnh đã bị chỉnh sửa",
  "Khác",
] as const;

// Prompt F3, VIỆC 5 — every fixed-grid calendar in the app displays
// Monday-first (Vietnamese convention), matching date-fns' weekStartsOn
// contract (1 = Monday). This does NOT change the stored day-of-week
// numbering used everywhere else (0=Sunday..6=Saturday, matching
// Prisma's Availability.dayOfWeek and JS Date.getUTCDay()) — see
// mondayFirstColumn() in lib/utils.ts for converting between the two.
export const WEEK_STARTS_ON = 1;

// Monday-first short labels for a fixed weekly grid header. Its own constant
// rather than reusing formatWeekdayShort() because that one is indexed by an
// actual date, not by column position — this header has no dates to hand.
//
// The two now share a vocabulary: formatWeekdayShort() used to return Intl's
// "vi-VN" short weekday ("Thứ 2".."Thứ 7", but "CN"), whose space made the
// non-Sunday labels wrap in a narrow day strip. It emits these same compact
// forms now, so every calendar in the app says T2..T7/CN.
export const WEEKDAY_SHORT_LABELS_VI = [
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "CN",
] as const;

// Hours before a PENDING ProfileMedia row is flagged overdue on
// /admin/moderation — the SLA target from Prompt B5's VIỆC 6.
export const MEDIA_MODERATION_SLA_HOURS = 24;

// Preset options shown on /admin/moderation's reject flow, mirroring
// KYC_REJECTION_REASONS' pattern for the identity-verification queue.
export const MEDIA_REJECTION_REASONS = [
  "Ảnh khỏa thân hoặc khiêu dâm",
  "Ảnh phô bày cơ thể mang tính gợi dục",
  "Nghi ngờ người trong ảnh dưới 18 tuổi",
  "Không có bằng chứng về quyền sử dụng ảnh",
  "Ảnh chất lượng thấp / không liên quan đến dịch vụ",
  "Khác",
] as const;

export const PAID_ROLES: Role[] = [
  "PHOTOGRAPHER",
  "VIDEOGRAPHER",
  "MAKEUP_ARTIST",
  "STUDIO",
  "CAMERA_SHOP",
  "COSTUME_SHOP",
  "MODEL",
];

// Roles that participate in the availability, booking, Fmap and opportunity
// flows. Neither shop role is here (project owner, 22/09/2026): a camera shop
// takes orders through Chợ F, and a costume shop is contacted by message —
// the customer picks an outfit from its catalogue and the dates, price and
// deposit are agreed in the chat, not on a calendar.
export const PROVIDER_ROLES: Role[] = [
  "PHOTOGRAPHER",
  "VIDEOGRAPHER",
  "MAKEUP_ARTIST",
  "STUDIO",
  "MODEL",
];

// Roles a customer can discover in Ffinding, in the browse filters, in the
// footer and on a landing page. Providers plus the costume shop: a costume
// shop has no calendar and no Chợ F listing, so being findable in search and
// contacted by message is the ONLY way a customer reaches it (project owner,
// 22/09/2026). CAMERA_SHOP is not here — it is added only while Chợ F is on,
// by the one caller that can read the flag, because a camera shop with no
// listings has nothing to show a searcher.
export const DISCOVERABLE_ROLES: Role[] = [...PROVIDER_ROLES, "COSTUME_SHOP"];

// Roles allowed to upload profile photos. A camera shop is out — its images
// are ProductImage rows managed from Listings. COSTUME_SHOP is IN even though
// it is not a provider: every outfit in its catalogue points at a
// ProfileMedia row, which is what puts outfit photos through the same
// moderation queue as portfolio photos. Its *public profile* shows no
// portfolio tab — only the catalogue (project owner, 22/09/2026).
export const PORTFOLIO_ROLES: Role[] = [...PROVIDER_ROLES, "COSTUME_SHOP"];

// Roles allowed to list on Chợ F, which carries photo/video EQUIPMENT only:
// the camera shop plus the crews who own gear. COSTUME_SHOP is deliberately
// absent — outfits are not products here, they are a catalogue on the shop's
// own profile (project owner, 21/09/2026, reconfirmed 22/09/2026). Every
// authenticated account can buy; gear rentals are arranged by message.
export const SELLER_ROLES: Role[] = [
  "CAMERA_SHOP",
  "PHOTOGRAPHER",
  "VIDEOGRAPHER",
  "STUDIO",
];

// Roles that present themselves as a business rather than a person.
export const SHOP_ROLES: Role[] = ["CAMERA_SHOP", "COSTUME_SHOP"];

/**
 * Shops whose public face is their Chợ F listings, so what must be approved
 * before the profile goes public is a product photo. Only the camera shop:
 * a costume shop is a shop too, but it may not list on Chợ F (owner,
 * 22/09/2026) — its outfit photos are ProfileMedia, like a portfolio.
 * Treating it as a storefront meant a verified costume shop with approved
 * photos could never be published (found 19/11/2026).
 */
export const STOREFRONT_ROLES: Role[] = SHOP_ROLES.filter((role) =>
  SELLER_ROLES.includes(role),
);

export const ROLE_LABELS: Record<Role, string> = {
  PHOTOGRAPHER: "Photographer",
  VIDEOGRAPHER: "Videographer",
  MAKEUP_ARTIST: "Make-up Artist",
  STUDIO: "Studio",
  CAMERA_SHOP: "Camera Shop",
  COSTUME_SHOP: "Costume Rental",
  MODEL: "Model",
  CUSTOMER: "Customer",
  ADMIN: "Admin",
};

// Prompt B4, VIỆC 5 — kebab-case URL slugs for the /[roleSlug]/[provinceSlug]
// SEO landing pages (see src/app/(public)/[roleSlug]/[provinceSlug]).
// PAID_ROLES-scoped (excludes CUSTOMER/ADMIN, which have no public landing
// page). CAMERA_SHOP's slug exists but the route itself only statically
// generates it when MARKETPLACE_ENABLED.
export const ROLE_SLUGS: Partial<Record<Role, string>> = {
  PHOTOGRAPHER: "photographer",
  VIDEOGRAPHER: "videographer",
  MAKEUP_ARTIST: "makeup-artist",
  STUDIO: "studio",
  CAMERA_SHOP: "camera-shop",
  COSTUME_SHOP: "costume-rental",
  MODEL: "model",
};

export const SLUG_TO_ROLE: Partial<Record<string, Role>> = Object.fromEntries(
  Object.entries(ROLE_SLUGS).map(([role, slug]) => [slug, role as Role]),
);

// Shared with report-modal.tsx and lib/validations/review.ts's
// reportSchema. "Inappropriate content" and "Appears to be a minor" are
// routed to a high-priority admin queue — see HIGH_PRIORITY_REPORT_REASONS
// and services/admin.ts's report handling.
export const REPORT_REASONS = [
  "Spam",
  "Fake",
  "Offensive",
  "Off-topic",
  "Personal information",
  "Inappropriate content",
  "Appears to be a minor",
  // Photo spots (services/places.ts): what goes wrong with a place is
  // rarely "offensive" — it is closed, private, unsafe, or the facts moved.
  "Wrong information",
  "Closed",
  "Private property",
  "Unsafe",
  "Other",
] as const;

const GENERAL_REPORT_REASONS: readonly (typeof REPORT_REASONS)[number][] = [
  "Spam",
  "Fake",
  "Offensive",
  "Off-topic",
  "Personal information",
  "Inappropriate content",
  "Appears to be a minor",
  "Other",
];

/** The reasons offered for each kind of thing that can be reported. */
export const REPORT_REASONS_BY_TARGET: Record<
  "review" | "user" | "message" | "product" | "post" | "place",
  readonly (typeof REPORT_REASONS)[number][]
> = {
  review: GENERAL_REPORT_REASONS,
  user: GENERAL_REPORT_REASONS,
  message: GENERAL_REPORT_REASONS,
  product: GENERAL_REPORT_REASONS,
  post: GENERAL_REPORT_REASONS,
  place: [
    "Wrong information",
    "Closed",
    "Private property",
    "Unsafe",
    "Inappropriate content",
    "Spam",
    "Other",
  ],
};

export const HIGH_PRIORITY_REPORT_REASONS: (typeof REPORT_REASONS)[number][] = [
  "Inappropriate content",
  "Appears to be a minor",
];

// Category groupings from the ProfileCategory enum, by which role they
// apply to — drives the browse page's "Style" filter (only shown once a
// single role is selected, since categories are role-specific).
export const CATEGORIES_BY_ROLE: Partial<Record<Role, ProfileCategory[]>> = {
  PHOTOGRAPHER: [
    "WEDDING",
    "PORTRAIT",
    "YEARBOOK",
    "FASHION",
    "COMMERCIAL",
    "EVENT",
    "PRODUCT",
    "FOOD",
    "LANDSCAPE",
    "STREET",
    "DOCUMENTARY",
    "CORPORATE",
    "REAL_ESTATE",
  ],
  VIDEOGRAPHER: [
    "WEDDING",
    "YEARBOOK",
    "EVENT",
    "MUSIC_VIDEO",
    "CORPORATE",
    "DOCUMENTARY",
    "COMMERCIAL",
  ],
  MAKEUP_ARTIST: ["BRIDAL", "EDITORIAL", "SFX", "NATURAL", "GLAM"],
  STUDIO: ["INDOOR", "OUTDOOR", "ROOFTOP", "CYCLORAMA", "GREEN_SCREEN"],
  COSTUME_SHOP: [
    "AO_DAI",
    "WEDDING_DRESS",
    "MENSWEAR",
    "EVENING_GOWN",
    "HISTORICAL",
    "COSPLAY",
    "KIDSWEAR",
    "ACCESSORIES",
  ],
  MODEL: [
    "FASHION_MODEL",
    "COMMERCIAL_MODEL",
    "FITNESS_MODEL",
    "PORTRAIT_MODEL",
    "HAND_FOOT_MODEL",
    "PLUS_SIZE",
    "PETITE",
    "MATURE",
    "ALTERNATIVE",
  ],
};

// Canonical ExperienceLevel enum order for building select options — pairs
// with the "experienceLevel" next-intl namespace (t(level)) for the labels.
export const EXPERIENCE_LEVELS: ExperienceLevel[] = [
  "NEW",
  "INTERMEDIATE",
  "EXPERIENCED",
  "PROFESSIONAL",
];

// Roles a given role can send booking requests to. MODEL only appears as a
// value (it receives bookings, never initiates them) — see the "who can
// book whom" table in .claude/skills/role-permissions/SKILL.md.
export const BOOKABLE_ROLES_BY_ROLE: Partial<Record<Role, Role[]>> = {
  CUSTOMER: [
    "PHOTOGRAPHER",
    "VIDEOGRAPHER",
    "MAKEUP_ARTIST",
    "STUDIO",
    "MODEL",
  ],
  PHOTOGRAPHER: ["MAKEUP_ARTIST", "STUDIO", "MODEL"],
  VIDEOGRAPHER: ["MAKEUP_ARTIST", "STUDIO", "MODEL"],
};
