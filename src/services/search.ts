import type {
  ExperienceLevel,
  Prisma,
  ProfileCategory,
  Role,
  ServiceKind,
} from "@prisma/client";

import { db } from "@/lib/db";
import { DISCOVERABLE_ROLES } from "@/lib/constants";
import { features } from "@/lib/features";
import { formatAdministrativeLocation } from "@/lib/location";
import { sanitizeSearchParams } from "@/lib/search/params";
import {
  ACTIVE_SERVICE_PRICES,
  priceFilterClauses,
  startingPrice,
} from "@/lib/starting-price";
import { providersAvailableForInterval } from "@/services/fmap";
import {
  escapeLike,
  foldVietnamese,
  SQL_FOLD_FROM,
  SQL_FOLD_TO,
} from "@/lib/vietnam/fold";
import {
  CACHE_KEY_VERSION,
  CACHE_TAGS,
  CACHE_TTL,
  reviveDates,
  unstable_cache,
} from "@/lib/cache";

// Who a customer can find in Ffinding. A costume shop belongs here even
// though it takes no bookings: search plus a message is the only route to it.
// The camera shop is the one role gated on Chợ F being open.
// Providers + the costume shop always; the camera shop only while Chợ F is
// on. Exported so the featured strip and its test use this same list instead
// of each hardcoding which roles are dormant.
export const SEARCHABLE_ROLES: Role[] = features.marketplaceEnabled
  ? [...DISCOVERABLE_ROLES, "CAMERA_SHOP"]
  : DISCOVERABLE_ROLES;

export type SortOption =
  "rating" | "price_asc" | "price_desc" | "newest" | "reviews";

export interface SearchParams {
  q?: string;
  roles?: Role[];
  /**
   * What the customer wants done, which is not the same question as who the
   * provider is. Filtering on this is the whole reason the column exists: a
   * search for PHOTOGRAPHY has to return the studio with a shooting crew as
   * well as the freelance photographer, and no role filter can express that.
   */
  serviceKinds?: ServiceKind[];
  city?: string;
  wardId?: string;
  minPrice?: number;
  maxPrice?: number;
  categories?: ProfileCategory[];
  minRating?: number;
  sort?: SortOption;
  page?: number;
  limit?: number;
  // Model-specific filters — only meaningful when `roles` is scoped to
  // exactly ["MODEL"] (the UI only reveals these when a single Model
  // filter is active, since combining them with other roles would wrongly
  // exclude every non-Model profile, whose these fields are always null).
  heightMin?: number;
  heightMax?: number;
  experienceLevel?: ExperienceLevel[];
  travelWilling?: boolean;
  // Redesign 09/2026 - "Ngày & giờ cần chụp": only providers free on this
  // day ("yyyy-MM-dd", Vietnam time), within from-to ("HH:mm") when given,
  // otherwise for at least one hour of it. Same rule as Bản đồ F
  // (services/fmap.ts providersAvailableForInterval).
  date?: string;
  from?: string;
  to?: string;
}

const PAGE_SIZE_DEFAULT = 24;

// Publish state alone is not enough to be public: a suspended or soft-deleted
// account keeps its `isPublished` Profile rows, so every public Profile query
// here (and the featured strip, and getPublicProfileUser) must also require a
// live owning user. Applied as a relation filter on `Profile.user`.
export const PUBLIC_USER_FILTER = {
  deletedAt: null,
  isSuspended: false,
  // No username means no public page (/profile/<username>); a card for such
  // an account linked to /profile/ and a 404.
  username: { not: null },
} as const;

const PROVIDER_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      username: true,
      avatar: true,
      ward: {
        select: {
          name: true,
          province: { select: { name: true } },
        },
      },
    },
  },
  province: { select: { name: true } },
  ward: {
    select: {
      name: true,
      province: { select: { name: true } },
    },
  },
  // Prompt B5, VIỆC 5 — public search must never surface unmoderated
  // media, same rule as public-profile.ts's getPublicProfileUser.
  // Prompt G5, VIỆC 3 — the card carousel shows up to 5 photos; per
  // profile here (groupProfilesByUser then slices the merged total to 5
  // too, since one person can hold several role-profiles).
  // deletedAt: null is not optional here — a photo the provider moved to
  // the trash (Prompt G3 soft delete) keeps its APPROVED status until the
  // purge cron removes it 7 days later, so filtering on moderation alone
  // kept showing deleted photos on browse cards for a week. The public
  // profile query already filters both; this one did not.
  media: {
    where: { moderationStatus: "APPROVED" as const, deletedAt: null },
    orderBy: { order: "asc" as const },
    take: 5,
  },
  // For the card's "from" price when the provider typed no price range —
  // see lib/starting-price.ts.
  services: ACTIVE_SERVICE_PRICES,
};

type ProviderProfile = Prisma.ProfileGetPayload<{
  include: typeof PROVIDER_INCLUDE;
}>;

/**
 * One provider (User) can hold several published Profile rows, one per role
 * (PHOTOGRAPHER, VIDEOGRAPHER, ...). Search results and the landing page's
 * featured strip must show one card per person, not one per role — so every
 * query here fetches Profile rows and then collapses them onto their shared
 * userId before pagination/sorting, using the lowest priceMin across roles
 * and the union of media/role badges.
 */
function groupProfilesByUser(
  profiles: ProviderProfile[],
  statsByUser: Map<string, { avg: number; count: number }>,
) {
  const byUser = new Map<string, ProviderProfile[]>();
  for (const profile of profiles) {
    const existing = byUser.get(profile.userId);
    if (existing) {
      existing.push(profile);
    } else {
      byUser.set(profile.userId, [profile]);
    }
  }

  return Array.from(byUser.values()).map((rawUserProfiles) => {
    // PAID_ROLES order (Photographer, Videographer, ...) rather than
    // insertion order, so a person's role badges/tabs are consistent
    // regardless of which profile they created first.
    const userProfiles = [...rawUserProfiles].sort(
      (a, b) =>
        DISCOVERABLE_ROLES.indexOf(a.role) - DISCOVERABLE_ROLES.indexOf(b.role),
    );
    const stats = statsByUser.get(userProfiles[0].userId) ?? {
      avg: 0,
      count: 0,
    };
    const priceMin = userProfiles.reduce<number | null>((min, p) => {
      const from = startingPrice(p);
      return from != null && (min === null || from < min) ? from : min;
    }, null);
    const createdAt = userProfiles.reduce(
      (latest, p) => (p.createdAt > latest ? p.createdAt : latest),
      userProfiles[0].createdAt,
    );
    const locatedProfile =
      userProfiles.find((profile) => profile.ward || profile.province) ??
      userProfiles[0];
    const location = formatAdministrativeLocation(
      locatedProfile,
      locatedProfile.wardId || locatedProfile.provinceId
        ? undefined
        : { ward: locatedProfile.user.ward },
    );

    return {
      userId: userProfiles[0].userId,
      // The profile a card's "Lưu" button saves (SavedProfile is per
      // profile): the person's first matching one, which under the
      // one-paid-role cap is their only one.
      profileId: userProfiles[0].id,
      user: userProfiles[0].user,
      location,
      roles: userProfiles.map((p) => p.role),
      // What they can be hired for, which is the information a role label
      // cannot carry — a STUDIO offering PHOTOGRAPHY is the case the whole
      // ServiceKind column exists for.
      serviceKinds: [...new Set(userProfiles.flatMap((p) => p.serviceKinds))],
      displayName: userProfiles.find((p) => p.displayName)?.displayName ?? null,
      priceMin,
      currency: userProfiles[0].currency,
      media: userProfiles.flatMap((p) => p.media).slice(0, 5),
      avgRating: stats.avg,
      reviewCount: stats.count,
      createdAt,
      // Prompt B4 VIỆC 4 — true if ANY of this person's matching profiles
      // takes bookings nationwide, so the browse card can show the badge
      // regardless of which specific role/profile matched the search.
      servesNationwide: userProfiles.some((p) => p.servesNationwide),
      // Styles across every matching profile - the landing page's featured
      // strip filters by them on phones (redesign 09/2026).
      categories: [...new Set(userProfiles.flatMap((p) => p.categories))],
    };
  });
}

export type ProviderCard = ReturnType<typeof groupProfilesByUser>[number];

// Nationwide-serving providers shown as a supplementary section under a
// thin province-scoped result — not paginated, just a small backfill list.
const NATIONWIDE_SECTION_SIZE = 6;
// Only shown when the province-scoped result is this thin (Prompt B4
// VIỆC 4's "kết quả chính < 5").
const NATIONWIDE_SECTION_THRESHOLD = 5;

/**
 * Profiles whose name, shop name, description or owner's name contain the
 * search text, ignoring Vietnamese accents on both sides — "nhiep" finds
 * "Nhiếp ảnh". Prisma's `contains` compares accents exactly, so this one
 * match runs in SQL (see lib/vietnam/fold.ts); every other filter stays
 * in the Prisma `where`.
 */
async function profileIdsMatchingText(q: string): Promise<string[]> {
  const pattern = `%${escapeLike(foldVietnamese(q))}%`;
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT p.id
    FROM profiles p
    JOIN users u ON u.id = p."userId"
    WHERE lower(translate(
      concat_ws(' ', p."displayName", p."shopName", p.description, u.name),
      ${SQL_FOLD_FROM}, ${SQL_FOLD_TO}
    )) LIKE ${pattern}
      AND p."isPublished" AND u."deletedAt" IS NULL AND NOT u."isSuspended"
    ORDER BY p.id
    LIMIT 2500
  `;
  return rows.map((row) => row.id);
}

function buildBaseWhere(
  params: SearchParams,
  textMatchIds?: string[],
): Prisma.ProfileWhereInput {
  // Also clamps an explicit ?roles=CAMERA_SHOP (a direct URL edit, not
  // just the UI's own role picker, which already omits that option) down
  // while the marketplace is off, rather than trusting it — but only
  // falls back to "every searchable role" when no roles filter was given
  // at all. If one *was* given and none of it survives the clamp (e.g.
  // ?roles=CAMERA_SHOP alone), `in: []` correctly matches nothing rather
  // than silently showing every provider instead.
  const requestedRoles =
    params.roles && params.roles.length > 0
      ? params.roles.filter((role) =>
          (SEARCHABLE_ROLES as Role[]).includes(role),
        )
      : undefined;
  const priceClauses = priceFilterClauses(params.minPrice, params.maxPrice);
  return {
    isPublished: true,
    user: PUBLIC_USER_FILTER,
    role: {
      in: requestedRoles ?? SEARCHABLE_ROLES,
    },
    ...(params.serviceKinds && params.serviceKinds.length > 0
      ? { serviceKinds: { hasSome: params.serviceKinds } }
      : {}),
    ...(params.categories && params.categories.length > 0
      ? { categories: { hasSome: params.categories } }
      : {}),
    ...(priceClauses.length > 0 ? { AND: priceClauses } : {}),
    ...(params.heightMin !== undefined || params.heightMax !== undefined
      ? {
          height: {
            ...(params.heightMin !== undefined
              ? { gte: params.heightMin }
              : {}),
            ...(params.heightMax !== undefined
              ? { lte: params.heightMax }
              : {}),
          },
        }
      : {}),
    ...(params.experienceLevel && params.experienceLevel.length > 0
      ? { experienceLevel: { in: params.experienceLevel } }
      : {}),
    ...(params.travelWilling ? { travelWilling: true } : {}),
    ...(params.q && textMatchIds ? { id: { in: textMatchIds } } : {}),
  };
}

/**
 * Runs one `where` clause through the shared match -> hydrate -> rate ->
 * sort pipeline. Used for both the primary (province-scoped or unscoped)
 * result set and the nationwide backfill section, which differ only in
 * their `where` clause and how many rows the caller keeps.
 */
async function resolveProviderCards(
  where: Prisma.ProfileWhereInput,
  sort: SortOption | undefined,
  minRating: number | undefined,
  excludeUserIds?: string[],
  availability?: { date: string; from?: string; to?: string },
) {
  // A user matches if ANY of their profiles satisfies the filters above
  // (role included) — find those first, then pull in the rest of that
  // user's published profiles so the card can show every active role, not
  // just the one that happened to match.
  const matches = await db.profile.findMany({
    where,
    select: { userId: true },
  });
  const excludeSet = new Set(excludeUserIds ?? []);
  let matchedUserIds = Array.from(
    new Set(matches.map((m) => m.userId).filter((id) => !excludeSet.has(id))),
  );
  if (availability) {
    const free = await providersAvailableForInterval(
      matchedUserIds,
      availability.date,
      availability.from,
      availability.to,
    );
    matchedUserIds = matchedUserIds.filter((id) => free.has(id));
  }

  // Independent once matchedUserIds is known — run together rather than
  // waiting on `profiles` before starting the review-stats query.
  const [profiles, reviewStats] = matchedUserIds.length
    ? await Promise.all([
        db.profile.findMany({
          where: {
            isPublished: true,
            user: PUBLIC_USER_FILTER,
            role: { in: SEARCHABLE_ROLES },
            userId: { in: matchedUserIds },
          },
          include: PROVIDER_INCLUDE,
        }),
        // Rating/review count aren't denormalized columns (see Step 3's
        // note on avoiding a trigger-maintained column at this scale) —
        // Review.reviewedId points at the User, so this is naturally
        // already per-person, not per-role.
        db.review.groupBy({
          by: ["reviewedId"],
          where: { reviewedId: { in: matchedUserIds } },
          _avg: { rating: true },
          _count: { rating: true },
        }),
      ])
    : [[], []];
  const statsByUser = new Map(
    reviewStats.map((s) => [
      s.reviewedId,
      { avg: s._avg.rating ?? 0, count: s._count.rating },
    ]),
  );

  let results = groupProfilesByUser(profiles, statsByUser);

  if (minRating !== undefined) {
    results = results.filter((r) => r.avgRating >= minRating);
  }

  return results.sort((a, b) => {
    // Providers with a portfolio always rank above providers without one,
    // whatever sort is chosen. On a marketplace whose whole product is
    // seeing someone's work, a card with no photo can't be evaluated at
    // any price or rating, so it belongs at the end of the list rather
    // than scattered through it. The chosen sort still fully orders
    // *within* each group — this only decides which group comes first.
    //
    // Safe to do in memory: this function sorts the complete matched set
    // and searchProfilesUncached paginates the sorted array afterwards,
    // so the ordering is stable across pages.
    const aHasPhotos = a.media.length > 0;
    const bHasPhotos = b.media.length > 0;
    if (aHasPhotos !== bHasPhotos) return aHasPhotos ? -1 : 1;

    switch (sort) {
      case "price_asc":
        return (a.priceMin ?? Infinity) - (b.priceMin ?? Infinity);
      case "price_desc":
        return (b.priceMin ?? -Infinity) - (a.priceMin ?? -Infinity);
      case "newest":
        return b.createdAt.getTime() - a.createdAt.getTime();
      case "reviews":
        return b.reviewCount - a.reviewCount;
      default:
        return b.avgRating - a.avgRating;
    }
  });
}

/**
 * Cards for a known set of people: a saved list, a list shared by link,
 * "recently viewed". They go through the same public rules and the same
 * card builder as a search, so someone unpublished, suspended or deleted
 * since they were saved is simply not in what comes back, and a card here
 * can never show what a search would not. Not cached: the set is one
 * visitor's own. The order is the search's default; the caller puts them in
 * the order it knows (when saved, when viewed).
 */
export async function getProviderCards(
  by: { profileIds: string[] } | { usernames: string[] },
): Promise<ProviderCard[]> {
  const wanted = "profileIds" in by ? by.profileIds : by.usernames;
  if (wanted.length === 0) return [];
  const base = buildBaseWhere({});
  const where: Prisma.ProfileWhereInput =
    "profileIds" in by
      ? { ...base, id: { in: by.profileIds } }
      : {
          ...base,
          user: { ...PUBLIC_USER_FILTER, username: { in: by.usernames } },
        };
  return resolveProviderCards(where, undefined, undefined);
}

/**
 * Which province a provider is in, for the /browse province filter.
 *
 * Resolved the same way services/bookings.ts resolves it when a booking is
 * created — the profile's own province first, then the owner's personal
 * ward's province — so search and booking can no longer disagree about
 * where someone is.
 *
 * They did disagree. This used to read Profile.provinceId and service areas
 * only, while the card itself displays User.location, which is derived from
 * the owner's personal ward. A provider who set their ward in account
 * settings but never set a province on the profile was shown on the card as
 * being in Hồ Chí Minh and then vanished the moment someone filtered by Hồ
 * Chí Minh. Nothing about that is visible to the provider, who would simply
 * get fewer bookings.
 *
 * The fallback only applies when the profile has NO province of its own
 * (`provinceId: null`). A provider who lives in Hồ Chí Minh but explicitly
 * listed their profile under Đà Nẵng meant Đà Nẵng, and must not be pulled
 * back into Hồ Chí Minh results by their home address.
 */
export function provinceMatch(provinceId: string): Prisma.ProfileWhereInput {
  return {
    OR: [
      { provinceId },
      { serviceAreas: { some: { provinceId } } },
      { provinceId: null, user: { ward: { provinceId } } },
    ],
  };
}

/**
 * Which ward a provider is in, for the /browse ward filter. Same shape and
 * same reasoning as provinceMatch() above.
 *
 * This used to match `profile.wardId === ward OR profile.wardId === null`,
 * treating "the profile has no ward" as "matches every ward". That was
 * meant for providers whose location is genuinely unknown, but it also
 * caught providers whose ward IS known — from their personal account —
 * and simply wasn't copied onto the profile. Reported by the project owner:
 * filtering by Phường An Đông returned a provider whose own card reads
 * Phường Bến Thành. No one on the platform is in An Đông; the right answer
 * was zero results.
 *
 * Now three branches, in the order they're trusted:
 *
 *  1. The profile's own ward.
 *  2. No profile ward → the owner's personal ward. A provider known to be
 *     in Bến Thành no longer turns up for An Đông.
 *  3. No ward on either → location genuinely unknown, still included. This
 *     is the original author's deliberate choice, kept: plenty of real
 *     providers (e.g. ones who roam a whole city) never set a ward, and
 *     dropping them from every ward search was producing false negatives.
 *     Nothing on their card contradicts the filter, because there's no
 *     ward on it to contradict.
 */
export function wardMatch(wardId: string): Prisma.ProfileWhereInput {
  return {
    OR: [
      { wardId },
      { wardId: null, user: { wardId } },
      { wardId: null, user: { wardId: null } },
    ],
  };
}

async function searchProfilesUncached(params: SearchParams) {
  const page = Math.max(1, params.page ?? 1);
  const limit = params.limit ?? PAGE_SIZE_DEFAULT;

  // Global facet-count query (role filter badges) — doesn't depend on
  // `params` at all, so it's kicked off here and only awaited once it's
  // actually needed below, letting it run alongside everything else
  // instead of queuing up after the filtered results resolve.
  const roleRowsPromise = db.profile.findMany({
    where: {
      isPublished: true,
      user: PUBLIC_USER_FILTER,
      role: { in: SEARCHABLE_ROLES },
    },
    select: { role: true, userId: true, categories: true },
  });

  // `city` carries a Province.code (Prompt B4) — the browse filter's
  // dropdown is populated straight from services/geography.ts's real
  // Province rows, not a hardcoded list (CLAUDE.md mục 9).
  const province = params.city
    ? await db.province.findUnique({ where: { code: params.city } })
    : null;

  const textMatchIds = params.q
    ? await profileIdsMatchingText(params.q)
    : undefined;
  const baseWhere = buildBaseWhere(params, textMatchIds);
  const withProvince: Prisma.ProfileWhereInput = province
    ? { AND: [baseWhere, provinceMatch(province.id)] }
    : baseWhere;

  const primaryWhere: Prisma.ProfileWhereInput = params.wardId
    ? { AND: [withProvince, wardMatch(params.wardId)] }
    : withProvince;

  const availability = params.date
    ? { date: params.date, from: params.from, to: params.to }
    : undefined;
  const results = await resolveProviderCards(
    primaryWhere,
    params.sort,
    params.minRating,
    undefined,
    availability,
  );

  const effectiveTotal = results.length;
  const paginated = results.slice((page - 1) * limit, page * limit);

  // Prompt B4 VIỆC 4 — "xử lý mật độ không đều": when a province filter is
  // active and the scoped result is thin, backfill with nationwide-serving
  // providers in a clearly separate section (never merged into `data`).
  let nationwide: ProviderCard[] = [];
  if (province && effectiveTotal < NATIONWIDE_SECTION_THRESHOLD) {
    const nationwideWhere: Prisma.ProfileWhereInput = {
      AND: [baseWhere, { servesNationwide: true }],
    };
    const nationwideResults = await resolveProviderCards(
      nationwideWhere,
      params.sort,
      params.minRating,
      results.map((r) => r.userId),
      availability,
    );
    nationwide = nationwideResults.slice(0, NATIONWIDE_SECTION_SIZE);
  }

  const roleRows = await roleRowsPromise;

  // Count unique providers per role, not profile rows — a role's Profile
  // rows already map 1:1 to users for that role (Profile has a
  // @@unique([userId, role]) constraint), but building the set explicitly
  // keeps this correct even if that assumption ever changes.
  const usersByRole = new Map<Role, Set<string>>();
  // Prompt G4, VIỆC 2 — "hiện số lượng provider theo từng thể loại" /
  // "0 provider thì làm mờ hoặc ẩn". Global counts, not scoped to the
  // current filter selection (same choice roleCounts already makes) —
  // category values are disjoint per role group (see CATEGORIES_BY_ROLE),
  // so there's no cross-role ambiguity in counting them together.
  const usersByCategory = new Map<ProfileCategory, Set<string>>();
  for (const row of roleRows) {
    const roleSet = usersByRole.get(row.role) ?? new Set<string>();
    roleSet.add(row.userId);
    usersByRole.set(row.role, roleSet);

    for (const category of row.categories) {
      const categorySet = usersByCategory.get(category) ?? new Set<string>();
      categorySet.add(row.userId);
      usersByCategory.set(category, categorySet);
    }
  }

  return {
    data: paginated,
    nationwide,
    total: effectiveTotal,
    page,
    totalPages: Math.max(1, Math.ceil(effectiveTotal / limit)),
    // Resolved from params.city (a Province.code) — callers use this to
    // display the real province name and, for the empty-state waitlist
    // form, its id (Prompt B4 VIỆC 4).
    province: province ? { id: province.id, name: province.name } : null,
    facets: {
      roles: SEARCHABLE_ROLES.map((role) => ({
        role,
        count: usersByRole.get(role)?.size ?? 0,
      })),
      categories: Object.fromEntries(
        Array.from(usersByCategory.entries()).map(([category, users]) => [
          category,
          users.size,
        ]),
      ) as Partial<Record<ProfileCategory, number>>,
    },
  };
}

// ---------------------------------------------------------------------------
// "Album dự án" tab (redesign 09/2026): published albums from providers who
// match the same filters as the artist tab, so switching tabs never widens
// or narrows the search. An album needs at least one approved photo to be
// shown, and only approved photos count or become its cover - the same bar
// the public profile applies.
// ---------------------------------------------------------------------------

const APPROVED_ALBUM_IMAGE = {
  type: "IMAGE",
  moderationStatus: "APPROVED",
  deletedAt: null,
} as const;

const ALBUM_PAGE_SIZE = 12;

async function searchAlbumsUncached(params: SearchParams) {
  const page = Math.max(1, params.page ?? 1);
  const limit = params.limit ?? ALBUM_PAGE_SIZE;
  const province = params.city
    ? await db.province.findUnique({ where: { code: params.city } })
    : null;
  // Text search looks at the album's own title as well as the provider.
  const textMatchIds = params.q
    ? await profileIdsMatchingText(params.q)
    : undefined;
  const profileWhere = buildBaseWhere({ ...params, q: undefined });
  const scoped: Prisma.ProfileWhereInput[] = [profileWhere];
  if (province) scoped.push(provinceMatch(province.id));
  if (params.wardId) scoped.push(wardMatch(params.wardId));

  const where: Prisma.AlbumWhereInput = {
    isPublished: true,
    deletedAt: null,
    media: { some: APPROVED_ALBUM_IMAGE },
    profile: { AND: scoped },
    ...(params.categories && params.categories.length > 0
      ? { category: { in: params.categories } }
      : {}),
    ...(params.q
      ? {
          OR: [
            { title: { contains: params.q, mode: "insensitive" } },
            { profileId: { in: textMatchIds ?? [] } },
          ],
        }
      : {}),
  };

  const [total, albums] = await Promise.all([
    db.album.count({ where }),
    db.album.findMany({
      where,
      orderBy: [
        { shootDate: { sort: "desc", nulls: "last" } },
        { createdAt: "desc" },
      ],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        coverMedia: {
          select: { url: true, moderationStatus: true, deletedAt: true },
        },
        media: {
          where: APPROVED_ALBUM_IMAGE,
          orderBy: { order: "asc" },
          take: 3,
          select: { url: true },
        },
        _count: { select: { media: { where: APPROVED_ALBUM_IMAGE } } },
        profile: {
          select: {
            role: true,
            displayName: true,
            user: { select: { name: true, username: true } },
          },
        },
      },
    }),
  ]);

  return {
    data: albums.map((album) => {
      const cover =
        album.coverMedia &&
        album.coverMedia.moderationStatus === "APPROVED" &&
        !album.coverMedia.deletedAt
          ? album.coverMedia.url
          : (album.media[0]?.url ?? null);
      return {
        id: album.id,
        title: album.title,
        description: album.description,
        category: album.category,
        coverUrl: cover,
        previewUrls: album.media.map((m) => m.url),
        photoCount: album._count.media,
        providerName:
          album.profile.displayName ?? album.profile.user.name ?? null,
        providerUsername: album.profile.user.username,
        providerRole: album.profile.role,
      };
    }),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

export type AlbumSearchResult = Awaited<
  ReturnType<typeof searchAlbumsUncached>
>;

const searchAlbumsCached = unstable_cache(
  (key: string) => searchAlbumsUncached(JSON.parse(key) as SearchParams),
  [CACHE_KEY_VERSION, "search", "albums"],
  { tags: [CACHE_TAGS.search], revalidate: CACHE_TTL.search },
);

/** Public album search for /browse's second tab. Cached like searchProfiles. */
export async function searchAlbums(params: SearchParams) {
  return reviveDates(
    await searchAlbumsCached(
      // The shoot-date filter is about people's calendars, not albums.
      canonicalParamsKey({
        ...sanitizeSearchParams(params),
        date: undefined,
        from: undefined,
        to: undefined,
      }),
    ),
  );
}

// A canonical string for the params object so `unstable_cache`'s key is
// deterministic regardless of the order callers happen to build the object
// in (the API route and the /browse page build it differently). Undefined
// fields are dropped; keys are sorted.
function canonicalParamsKey(params: SearchParams): string {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(Object.fromEntries(entries));
}

const searchProfilesCached = unstable_cache(
  (key: string) => searchProfilesUncached(JSON.parse(key) as SearchParams),
  [CACHE_KEY_VERSION, "search", "profiles"],
  { tags: [CACHE_TAGS.search], revalidate: CACHE_TTL.search },
);

/**
 * Public search. Cached in the Data Cache for ~90s, keyed by the (canonical)
 * filter set, tagged `search` so any mutation that can move a profile in or
 * out of results invalidates it (see revalidatePublicProfile /
 * revalidateSearch). Fully public — never fed a session or per-user value.
 */
export async function searchProfiles(params: SearchParams) {
  return reviveDates(
    await searchProfilesCached(
      canonicalParamsKey(sanitizeSearchParams(params)),
    ),
  );
}

/**
 * A review only counts toward the featured strip if the person it is *about*
 * is themselves eligible to appear there: a live (not suspended, not
 * soft-deleted) account holding at least one published profile in a searchable
 * role.
 *
 * This must constrain the `groupBy` itself, not only the `findMany` after it.
 * `groupBy` applies `take` after ordering by average rating, so filtering
 * afterwards let an ineligible high-rated user — unpublished, suspended,
 * soft-deleted, CUSTOMER-only, or holding a role that is not searchable while
 * the marketplace flag is off — consume one of the `limit` slots and produce
 * no card. Worse, an eligible rated provider ranked just below the cutoff was
 * never considered at all: the slot fell through to the "newest published"
 * backfill, which orders by createdAt, so the strip quietly degraded from
 * "top rated" to "newest" while genuinely rated providers existed.
 */
export const FEATURED_RATED_PROVIDER_WHERE = {
  reviewed: {
    ...PUBLIC_USER_FILTER,
    profiles: {
      some: { isPublished: true, role: { in: SEARCHABLE_ROLES } },
    },
  },
} satisfies Prisma.ReviewWhereInput;

/**
 * Top-rated published providers for the landing page's "Featured near you"
 * section, backfilled with the newest published providers when there aren't
 * enough reviewed ones yet — never pads with fake data.
 */
// The landing page's featured strip is a shop window for a portfolio
// marketplace: a card with nothing to show sells nobody. Providers with no
// approved photo are excluded outright rather than padded in — the strip
// showing three of four cards reading "no portfolio yet" was the first
// thing a visitor saw.
const HAS_APPROVED_MEDIA = {
  some: { moderationStatus: "APPROVED", deletedAt: null },
} satisfies Prisma.ProfileMediaListRelationFilter;

async function getFeaturedProfilesUncached(limit = 4) {
  // A groupBy only returns groups that have at least one row, so every
  // entry here already has reviewCount >= 1. reviewedId is a User, so this
  // is already deduplicated by person, not by role. The `where` restricts the
  // ranking to providers who can actually be shown, so `take` spends all
  // `limit` slots on real candidates — see FEATURED_RATED_PROVIDER_WHERE.
  const rated = await db.review.groupBy({
    by: ["reviewedId"],
    where: FEATURED_RATED_PROVIDER_WHERE,
    _avg: { rating: true },
    _count: { rating: true },
    orderBy: { _avg: { rating: "desc" } },
    take: limit,
  });

  const statsByUser = new Map(
    rated.map((r) => [
      r.reviewedId,
      { avg: r._avg.rating ?? 0, count: r._count.rating },
    ]),
  );

  const ratedProfiles = rated.length
    ? await db.profile.findMany({
        where: {
          isPublished: true,
          user: PUBLIC_USER_FILTER,
          role: { in: SEARCHABLE_ROLES },
          userId: { in: rated.map((r) => r.reviewedId) },
          media: HAS_APPROVED_MEDIA,
        },
        include: PROVIDER_INCLUDE,
      })
    : [];

  let featured = groupProfilesByUser(ratedProfiles, statsByUser).sort(
    (a, b) => b.avgRating - a.avgRating,
  );

  if (featured.length < limit) {
    const excludeUserIds = featured.map((p) => p.userId);
    const needed = limit - featured.length;
    // Over-fetch: a user can have up to one profile per SEARCHABLE_ROLES
    // entry, so grouping this batch by user may yield fewer than `needed`
    // new people.
    const fallbackProfiles = await db.profile.findMany({
      where: {
        isPublished: true,
        user: PUBLIC_USER_FILTER,
        role: { in: SEARCHABLE_ROLES },
        userId: excludeUserIds.length ? { notIn: excludeUserIds } : undefined,
        media: HAS_APPROVED_MEDIA,
      },
      orderBy: { createdAt: "desc" },
      take: needed * SEARCHABLE_ROLES.length,
      include: PROVIDER_INCLUDE,
    });
    const fallback = groupProfilesByUser(fallbackProfiles, new Map())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, needed);
    featured = [...featured, ...fallback];
  }

  return featured;
}

const getFeaturedProfilesCached = unstable_cache(
  (limit: number) => getFeaturedProfilesUncached(limit),
  [CACHE_KEY_VERSION, "search", "featured"],
  { tags: [CACHE_TAGS.search], revalidate: CACHE_TTL.featured },
);

/**
 * Cached (~10m, tag `search`) wrapper around the featured strip. Public,
 * visitor-independent. Invalidated alongside search results by any profile /
 * review / verification mutation.
 */
export async function getFeaturedProfiles(limit = 4) {
  return reviveDates(await getFeaturedProfilesCached(limit));
}

/**
 * What makes a single photo public: an approved, undeleted image, inside
 * a published album, of a published profile whose account is live. The
 * darkroom and the mood board (services/moodboard.ts) both read through
 * this, so neither can show a photo that search would not.
 */
export function publicPhotoWhere(): Prisma.ProfileMediaWhereInput {
  return {
    ...APPROVED_ALBUM_IMAGE,
    album: { isPublished: true, deletedAt: null },
    profile: buildBaseWhere({}),
  };
}

/**
 * One random public photo for the home page's darkroom ("Rửa một tấm").
 * The same public rules as search: an approved, undeleted image, inside a
 * published album, of a published profile whose account is live. Not
 * cached - the point is a different print each time. `exclude` holds the
 * photos this visitor has already developed, so a small catalogue does not
 * hand the same one back twice in a row; when everything is excluded it
 * starts over.
 */
export async function getDarkroomPrint(exclude: string[] = []) {
  const base = publicPhotoWhere();
  let where: Prisma.ProfileMediaWhereInput =
    exclude.length > 0 ? { ...base, id: { notIn: exclude } } : base;
  let total = await db.profileMedia.count({ where });
  if (total === 0 && exclude.length > 0) {
    where = base;
    total = await db.profileMedia.count({ where });
  }
  if (total === 0) return null;

  const media = await db.profileMedia.findFirst({
    where,
    orderBy: { id: "asc" },
    skip: Math.floor(Math.random() * total),
    select: {
      id: true,
      url: true,
      width: true,
      height: true,
      album: { select: { category: true } },
      profile: {
        select: {
          role: true,
          displayName: true,
          priceMin: true,
          province: { select: { name: true } },
          ward: { select: { name: true } },
          user: { select: { name: true, username: true } },
        },
      },
    },
  });
  if (!media || !media.profile.user.username) return null;
  return {
    id: media.id,
    url: media.url,
    width: media.width,
    height: media.height,
    category: media.album?.category ?? null,
    role: media.profile.role,
    name: media.profile.displayName ?? media.profile.user.name ?? null,
    username: media.profile.user.username,
    priceMin: media.profile.priceMin,
    province: media.profile.province?.name ?? null,
    ward: media.profile.ward?.name ?? null,
  };
}
