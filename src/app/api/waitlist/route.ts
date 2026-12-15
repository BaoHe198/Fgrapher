import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import { checkSharedRateLimit, getClientIp } from "@/lib/rate-limit";
import { getCreateWaitlistEntrySchema } from "@/lib/validations/waitlist";
import { requestWaitlistConfirmation } from "@/services/waitlist";

export async function POST(request: Request) {
  const [t, authT] = await Promise.all([
    getTranslations("apiMessages.waitlist"),
    getTranslations("apiMessages.auth"),
  ]);
  const parsed = getCreateWaitlistEntrySchema(t).safeParse(
    await request.json().catch(() => null),
    { error: () => t("invalidInput") },
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        data: null,
        error: "validation_error",
        message: parsed.error.issues[0]?.message ?? t("invalidInput"),
      },
      { status: 400 },
    );
  }

  const ipLimit = await checkSharedRateLimit(
    `waitlist:ip:${getClientIp(request)}`,
    { max: 15, windowMs: 60 * 60 * 1000 },
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        data: null,
        error: "too_many_requests",
        message: authT("tooManyRequests"),
      },
      {
        status: 429,
        headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
      },
    );
  }

  try {
    const province = await db.province.findUnique({
      where: { id: parsed.data.provinceId },
      select: { id: true },
    });
    if (!province) {
      return NextResponse.json(
        { data: null, error: "invalid_province", message: t("invalidInput") },
        { status: 400 },
      );
    }

    const emailLimit = await checkSharedRateLimit(
      `waitlist:email:${parsed.data.email}`,
      { max: 3, windowMs: 60 * 60 * 1000 },
    );
    if (emailLimit.allowed) await requestWaitlistConfirmation(parsed.data);
    return NextResponse.json(
      { data: null, error: null, message: t("added") },
      { status: 202 },
    );
  } catch (error) {
    console.error("[waitlist] Could not issue confirmation", error);
    return NextResponse.json(
      { data: null, error: "server_error", message: authT("invalidInput") },
      { status: 500 },
    );
  }
}
