import { NextResponse } from "next/server";

import { appUrl } from "@/lib/app-url";
import { checkSharedRateLimit, getClientIp } from "@/lib/rate-limit";
import { confirmWaitlistEntry } from "@/services/waitlist";

export async function POST(request: Request) {
  const limit = await checkSharedRateLimit(
    `waitlist-confirm:${getClientIp(request)}`,
    { max: 30, windowMs: 60 * 60 * 1000 },
  );
  if (!limit.allowed)
    return NextResponse.redirect(
      appUrl("/waitlist/confirm?status=limited"),
      303,
    );

  const form = await request.formData().catch(() => null);
  const token = form?.get("token");
  try {
    const confirmed =
      typeof token === "string" && (await confirmWaitlistEntry(token));
    return NextResponse.redirect(
      appUrl(
        confirmed
          ? "/waitlist/confirm?status=confirmed"
          : "/waitlist/confirm?status=invalid",
      ),
      303,
    );
  } catch (error) {
    console.error("[waitlist] Could not confirm registration", error);
    return NextResponse.redirect(appUrl("/waitlist/confirm?status=retry"), 303);
  }
}
