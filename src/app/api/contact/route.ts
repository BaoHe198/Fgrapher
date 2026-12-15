import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { getSupportEmail, sendEmail } from "@/lib/email";
import { escapeHtml } from "@/lib/utils";
import { checkSharedRateLimit, getClientIp } from "@/lib/rate-limit";

function getContactSchema(t: (key: string) => string) {
  return z.object({
    name: z.string().min(1, t("nameRequired")).max(100, t("nameTooLong")),
    email: z.string().email(t("emailInvalid")),
    message: z
      .string()
      .min(10, t("messageTooShort"))
      .max(5000, t("messageTooLong")),
  });
}

// Per IP, and Vietnamese mobile carriers put many subscribers behind one
// shared address (CGNAT), as do venue and office wifi: this is a ceiling
// against scripted abuse, set high enough not to lock out real people who
// happen to share an IP. Tight per-person limits live on the email/account.
const CONTACT_RATE_LIMIT = { max: 20, windowMs: 60 * 60 * 1000 };

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.contact");

  const ip = getClientIp(request);
  const rateLimit = await checkSharedRateLimit(
    `contact:${ip}`,
    CONTACT_RATE_LIMIT,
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
  const parsed = getContactSchema(t).safeParse(body, {
    error: () => t("invalidInput"),
  });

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

  const { name, email, message } = parsed.data;
  const result = await sendEmail({
    to: getSupportEmail(),
    // A subject line is not markup — escaping it would show the sender
    // literal entities like `&#39;` in their name.
    subject: `Contact form: ${name}`,
    html: `<p>From: ${escapeHtml(name)} (${escapeHtml(email)})</p><p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>`,
  });

  // Queued counts as accepted: the retry cron owns it from here, and
  // telling someone their message failed when it's durably stored just
  // gets it sent twice.
  if (!result.success && !result.queued) {
    return NextResponse.json(
      {
        data: null,
        error: "email_send_failed",
        message: t("failedToSend"),
      },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { data: null, error: null, message: t("messageSent") },
    { status: 200 },
  );
}
