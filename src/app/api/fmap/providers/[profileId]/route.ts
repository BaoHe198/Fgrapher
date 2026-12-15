import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getFmapProviderPreview } from "@/services/fmap";

// Per IP, and Vietnamese mobile carriers put many subscribers behind one
// shared address (CGNAT), as do venue and office wifi: this is a ceiling
// against scripted abuse, set high enough not to lock out real people who
// happen to share an IP. Tight per-person limits live on the email/account.
const PREVIEW_RATE_LIMIT = { max: 300, windowMs: 60 * 1000 };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ profileId: string }> },
) {
  const t = await getTranslations("apiMessages.search");
  const ip = getClientIp(request);
  const rateLimit = checkRateLimit(`fmap-preview:${ip}`, PREVIEW_RATE_LIMIT);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { data: null, error: "too_many_requests", message: t("tooManyRequests") },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const { profileId } = await params;
  if (!profileId || profileId.length > 64) {
    return NextResponse.json(
      { data: null, error: "invalid_profile", message: t("invalidProvider") },
      { status: 400 },
    );
  }

  try {
    const preview = await getFmapProviderPreview(profileId);
    if (!preview) {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("providerNotFound") },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { data: preview, error: null, message: null },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { data: null, error: "server_error", message: t("previewFailed") },
      { status: 500 },
    );
  }
}
