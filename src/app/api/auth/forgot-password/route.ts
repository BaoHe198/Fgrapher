import { findUserIdByEmail } from "@/services/user-lookup";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { checkSharedRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendPasswordResetEmail } from "@/services/password-reset";

function getForgotPasswordSchema(tv: (key: string) => string) {
  return z.object({ email: z.string().email(tv("emailInvalid")) });
}

// Keyed by IP, not email — the endpoint always reports success regardless
// of whether the account exists (see below), so this can't be used to
// enumerate registered emails; it's purely a cap on how many reset emails
// one source can trigger (email-bombing) and how many token rows it can
// insert per hour, unrelated to which specific address is targeted.
// Per IP, and Vietnamese mobile carriers put many subscribers behind one
// shared address (CGNAT), as do venue and office wifi: this is a ceiling
// against scripted abuse, set high enough not to lock out real people who
// happen to share an IP. Tight per-person limits live on the email/account.
const FORGOT_PASSWORD_RATE_LIMIT = { max: 30, windowMs: 60 * 60 * 1000 };
// Per address: stops anyone flooding one inbox with reset emails, now that
// the IP ceiling above is loose.
const FORGOT_PASSWORD_EMAIL_RATE_LIMIT = { max: 3, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.auth");

  const ip = getClientIp(request);
  const rateLimit = await checkSharedRateLimit(
    `forgot-password:${ip}`,
    FORGOT_PASSWORD_RATE_LIMIT,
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

  const body = await request.json();
  const parsed = getForgotPasswordSchema(
    await getTranslations("libServices.validation.auth"),
  ).safeParse(body, { error: () => t("invalidInput") });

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

  const { email } = parsed.data;
  const userId = await findUserIdByEmail(email);
  const user = userId
    ? await db.user.findUnique({ where: { id: userId } })
    : null;

  // Always report success, even if no account exists, so this endpoint
  // can't be used to enumerate registered emails. sendPasswordResetEmail
  // never throws, so a failure issuing or sending the link can't turn into
  // a 500 that only registered addresses would ever produce.
  // Over the per-address limit, answer exactly as usual and send nothing,
  // so the response still reveals nothing about which emails exist.
  const emailLimit = await checkSharedRateLimit(
    `forgot-password:email:${email.toLowerCase()}`,
    FORGOT_PASSWORD_EMAIL_RATE_LIMIT,
  );
  if (user && emailLimit.allowed) {
    await sendPasswordResetEmail({ userId: user.id, email: user.email });
  }

  return NextResponse.json(
    {
      data: null,
      error: null,
      message: t("resetLinkSent"),
    },
    { status: 200 },
  );
}
