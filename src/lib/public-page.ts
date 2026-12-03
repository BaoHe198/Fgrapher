import type { Prisma } from "@prisma/client";

import { PAID_ROLES } from "@/lib/constants";

/**
 * Which accounts have a page at /profile/<username>.
 *
 * Only a provider or shop with a published page has one. A customer has a
 * username but no page, and so does a provider who has not published yet. A
 * "Xem hồ sơ" link built from the username alone therefore opened "Không
 * tìm thấy trang" for every customer: in a booking's detail, in a chat, and
 * under every request in Cộng đồng F (sweep of 03/12/2026).
 *
 * This is the profile half of the page's own test (services/public-profile.ts
 * loads with it). The account half, not suspended and not deleted, is the
 * caller's: most lists already leave such accounts out.
 */
export const PUBLIC_PAGE_PROFILES = {
  isPublished: true,
  role: { in: PAID_ROLES },
} satisfies Prisma.ProfileWhereInput;

/** What to select on a user to answer hasPublicPage() for it. */
export const PUBLIC_PAGE_PROFILE_SELECT = {
  where: PUBLIC_PAGE_PROFILES,
  select: { id: true },
  take: 1,
} satisfies Prisma.User$profilesArgs;

interface PublicPageFacts {
  username: string | null;
  profiles: unknown[];
  isSuspended?: boolean;
  deletedAt?: Date | string | null;
}

/**
 * Whether a link to this account's public page has anywhere to go.
 * `profiles` must have been selected with PUBLIC_PAGE_PROFILES.
 */
export function hasPublicPage(user: PublicPageFacts): boolean {
  return (
    Boolean(user.username) &&
    user.profiles.length > 0 &&
    !user.isSuspended &&
    !user.deletedAt
  );
}
