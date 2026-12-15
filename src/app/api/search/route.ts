import type { ProfileCategory, Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { PUBLIC_SEARCH_CACHE_CONTROL } from "@/lib/cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { ServiceKind } from "@prisma/client";

import { normalizeSort } from "@/lib/search/params";
import { searchProfiles } from "@/services/search";

// Fully public, no auth gate (by design — search has to work for
// anonymous visitors), and every call runs several DB queries
// (services/search.ts's searchProfiles). Generous enough for real
// browsing (rapid filter changes can fire a handful of calls in a burst)
// but caps a scripted scraping/DoS loop, which had no resistance before.
// Per IP, and Vietnamese mobile carriers put many subscribers behind one
// shared address (CGNAT), as do venue and office wifi: this is a ceiling
// against scripted abuse, set high enough not to lock out real people who
// happen to share an IP. Tight per-person limits live on the email/account.
const SEARCH_RATE_LIMIT = { max: 200, windowMs: 60 * 1000 };

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`search:${ip}`, SEARCH_RATE_LIMIT);
  if (!rateLimit.allowed) {
    // Translated only here: the answer below is shared through the CDN, so
    // this route reads no cookie on its normal path.
    const t = await getTranslations("apiMessages.search");
    return NextResponse.json(
      { data: null, error: "too_many_requests", message: t("tooManyRequests") },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const { searchParams } = new URL(request.url);

  const q = searchParams.get("q") ?? undefined;
  const serviceKinds = searchParams
    .get("services")
    ?.split(",")
    .filter(Boolean) as ServiceKind[] | undefined;
  const roles = searchParams.get("roles")?.split(",").filter(Boolean) as
    Role[] | undefined;
  const city = searchParams.get("city") ?? undefined;
  const minPrice = searchParams.get("minPrice")
    ? Number(searchParams.get("minPrice"))
    : undefined;
  const maxPrice = searchParams.get("maxPrice")
    ? Number(searchParams.get("maxPrice"))
    : undefined;
  const categories = searchParams
    .get("categories")
    ?.split(",")
    .filter(Boolean) as ProfileCategory[] | undefined;
  const minRating = searchParams.get("minRating")
    ? Number(searchParams.get("minRating"))
    : undefined;
  const sortParam = searchParams.get("sort");
  const sort = normalizeSort(sortParam);
  const page = searchParams.get("page") ? Number(searchParams.get("page")) : 1;

  const result = await searchProfiles({
    q,
    roles,
    serviceKinds,
    city,
    minPrice,
    maxPrice,
    categories,
    minRating,
    sort,
    page,
  });

  return NextResponse.json(
    {
      data: result.data,
      nationwide: result.nationwide,
      province: result.province,
      error: null,
      message: null,
      total: result.total,
      page: result.page,
      totalPages: result.totalPages,
      facets: result.facets,
    },
    // No shared cache: results carry per-account visibility, and a CDN window
    // would outlive revalidateTag (which only reaches the origin Data Cache),
    // serving a just-suspended or deleted provider. Caching for this endpoint
    // is the ~90s Data Cache in services/search.ts plus immediate tag
    // invalidation — see PUBLIC_SEARCH_CACHE_CONTROL.
    { status: 200, headers: { "Cache-Control": PUBLIC_SEARCH_CACHE_CONTROL } },
  );
}
