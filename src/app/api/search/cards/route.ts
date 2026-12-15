import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { toArtistCardData } from "@/lib/artist-card-data";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  cleanRecentlyViewed,
  RECENTLY_VIEWED_MAX,
} from "@/lib/recently-viewed";
import { getProviderCards } from "@/services/search";

// Cards for the artists a visitor looked at recently. The browser keeps the
// list (lib/recently-viewed.ts) and sends the usernames here; what comes
// back is today's public card for each, through the search's own rules, so
// someone unpublished since then simply is not in the answer. Public, like
// search itself: nothing here is about the person asking.
const RATE_LIMIT = { max: 60, windowMs: 60 * 1000 };

export async function GET(request: Request) {
  const t = await getTranslations("apiMessages.search");
  const rateLimit = checkRateLimit(
    `search-cards:${getClientIp(request)}`,
    RATE_LIMIT,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { data: null, error: "too_many_requests", message: t("tooManyRequests") },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  try {
    const asked = new URL(request.url).searchParams.get("u") ?? "";
    const usernames = cleanRecentlyViewed(asked.split(",")).slice(
      0,
      RECENTLY_VIEWED_MAX,
    );
    const cards = await getProviderCards({ usernames });
    const byUsername = new Map(
      cards.map((card) => [card.user.username ?? "", toArtistCardData(card)]),
    );
    // In the order asked for: most recently viewed first.
    const data = usernames.flatMap((username) => {
      const card = byUsername.get(username);
      return card ? [card] : [];
    });
    return NextResponse.json(
      { data, error: null, message: null },
      // The address holds what one visitor looked at: not for a shared cache.
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { data: null, error: "server_error", message: t("cardsFailed") },
      { status: 500 },
    );
  }
}
