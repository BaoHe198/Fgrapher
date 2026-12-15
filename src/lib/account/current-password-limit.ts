import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { checkSharedRateLimit } from "@/lib/rate-limit";

export async function currentPasswordLimit(userId: string) {
  const decision = await checkSharedRateLimit(`current-password:${userId}`, {
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (decision.allowed) return null;

  const t = await getTranslations("apiMessages.auth");
  return NextResponse.json(
    { data: null, error: "too_many_requests", message: t("tooManyRequests") },
    {
      status: 429,
      headers: { "Retry-After": String(decision.retryAfterSeconds) },
    },
  );
}
