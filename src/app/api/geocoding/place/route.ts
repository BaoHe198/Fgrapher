import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { checkRateLimit } from "@/lib/rate-limit";
import { resolveSuggestion } from "@/services/geocoding";

const PLACE_RATE_LIMIT = { max: 30, windowMs: 60 * 1000 };

// Coordinates for one address suggestion. Goong's autocomplete returns
// place ids only, so the form calls this once the provider picks a line.
export async function GET(request: Request) {
  const t = await getTranslations("apiMessages.search");
  let session;
  try {
    session = await requireAuth();
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    throw err;
  }

  const rateLimit = checkRateLimit(
    `geocode-place:${session.user.id}`,
    PLACE_RATE_LIMIT,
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

  const { searchParams } = new URL(request.url);
  const parsed = z
    .object({ id: z.string().min(1).max(200) })
    .safeParse({ id: searchParams.get("id") ?? "" });
  if (!parsed.success) {
    return NextResponse.json(
      { data: null, error: "invalid_query", message: t("invalidPlace") },
      { status: 400 },
    );
  }

  try {
    const result = await resolveSuggestion(parsed.data.id);
    if (!result.success) {
      return NextResponse.json(
        {
          data: null,
          error: result.reason,
          message: t("addressNotLocated"),
        },
        { status: result.reason === "not_configured" ? 503 : 502 },
      );
    }
    return NextResponse.json(
      {
        data: { latitude: result.latitude, longitude: result.longitude },
        error: null,
        message: null,
      },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json(
      { data: null, error: "server_error", message: t("lookupFailed") },
      { status: 500 },
    );
  }
}
