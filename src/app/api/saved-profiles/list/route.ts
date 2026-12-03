import { getTranslations } from "next-intl/server";
import { NextResponse } from "next/server";

import { requireAuth } from "@/lib/auth-helpers";
import { moveSavedProfileSchema } from "@/lib/validations/saved-list";
import { moveSavedProfile } from "@/services/saved-lists";

import { fail, savedListFailure } from "../../saved-lists/shared";

// Put a saved artist in one of the signed-in user's lists, or (listId null)
// take them out of every list. Someone not saved yet is saved by this.
export async function PUT(request: Request) {
  const t = await getTranslations("apiMessages.savedLists");
  try {
    const session = await requireAuth();
    const parsed = moveSavedProfileSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return fail("validation_error", t("invalidInput"), 400);
    }
    await moveSavedProfile(
      session.user.id,
      parsed.data.profileId,
      parsed.data.listId,
    );
    return NextResponse.json(
      { data: null, error: null, message: t("moved") },
      { status: 200 },
    );
  } catch (err) {
    return savedListFailure(err, t, "saveFailed");
  }
}
