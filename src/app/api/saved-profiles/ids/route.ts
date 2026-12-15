import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/db";

// Which profiles the signed-in viewer has saved, as ids only. The cards on
// the home page and Tìm kiếm F come from a cache shared by every visitor, so
// they cannot carry "you saved this"; the page asks here once and fills the
// bookmarks in (lib/saved-profiles-store.ts). The full list, with the
// profiles themselves, is GET /api/saved-profiles.
export async function GET() {
  const t = await getTranslations("apiMessages.savedProfiles");
  try {
    const session = await requireAuth();
    const saved = await db.savedProfile.findMany({
      where: { userId: session.user.id },
      select: { profileId: true },
    });
    return NextResponse.json(
      { data: saved.map((row) => row.profileId), error: null, message: null },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message: t("loadFailed"),
      },
      { status: 500 },
    );
  }
}
