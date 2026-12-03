import { getTranslations } from "next-intl/server";
import { NextResponse } from "next/server";

import { requireAuth } from "@/lib/auth-helpers";
import { updateSavedListSchema } from "@/lib/validations/saved-list";
import {
  deleteSavedList,
  renameSavedList,
  setSavedListShared,
} from "@/services/saved-lists";

import { fail, savedListFailure } from "../shared";

// One of the signed-in user's own lists: rename it, turn its share link on
// or off, or delete it. A list that is not theirs answers "not found", the
// same as one that does not exist.

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.savedLists");
  try {
    const session = await requireAuth();
    const { id } = await params;
    const parsed = updateSavedListSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return fail("validation_error", t("invalidName"), 400);
    }
    let list =
      parsed.data.name !== undefined
        ? await renameSavedList(session.user.id, id, parsed.data.name)
        : null;
    if (parsed.data.shared !== undefined) {
      list = await setSavedListShared(session.user.id, id, parsed.data.shared);
    }
    return NextResponse.json(
      {
        // The token goes only to the list's owner, who needs it for the link.
        data: list,
        error: null,
        message: t("saved"),
      },
      { status: 200 },
    );
  } catch (err) {
    return savedListFailure(err, t, "saveFailed");
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.savedLists");
  try {
    const session = await requireAuth();
    const { id } = await params;
    await deleteSavedList(session.user.id, id);
    return NextResponse.json(
      { data: null, error: null, message: t("deleted") },
      { status: 200 },
    );
  } catch (err) {
    return savedListFailure(err, t, "saveFailed");
  }
}
