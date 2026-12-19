import { NextResponse } from "next/server";

import { AuthError, requireCronSecret } from "@/lib/auth-helpers";
import { eraseExpiredClosedAccounts } from "@/services/closed-accounts";
import { purgeExpiredKycDocuments } from "@/services/verification";

// The daily personal-data retention run: identity documents 90 days after
// review, and accounts deactivated more than CLOSED_ACCOUNT_RETENTION_DAYS
// ago (lib/account/closure.ts). One cron entry for both, because the Vercel
// Hobby plan allows one run per day per cron and the route keeps its old
// path. Runs at 03:00, before the 05:30 upload clean-up, which then deletes
// the Cloudinary files the erasures queued.
export const maxDuration = 60;

export async function GET(request: Request) {
  try {
    requireCronSecret(request);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    throw err;
  }

  const purgedCount = await purgeExpiredKycDocuments();
  const accounts = await eraseExpiredClosedAccounts();

  return NextResponse.json(
    { data: { purgedCount, accounts }, error: null, message: null },
    { status: 200 },
  );
}
