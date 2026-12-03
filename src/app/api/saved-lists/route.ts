import { getTranslations } from "next-intl/server";
import { NextResponse } from "next/server";

import { requireAuth } from "@/lib/auth-helpers";
import { createSavedListSchema } from "@/lib/validations/saved-list";
import {
  createSavedList,
  listSavedLists,
  savedProfileListId,
} from "@/services/saved-lists";

import { fail, savedListFailure } from "./shared";

// "Danh sách đã lưu": the signed-in user's own lists. Whose lists they are
// comes from the session, never from the request.

/**
 * The lists, for the "choose a list" dialog. With ?profileId= it also says
 * which list that artist is in: an id, null for "saved, in no list", and
 * absent when the artist is not saved at all.
 */
export async function GET(request: Request) {
  const t = await getTranslations("apiMessages.savedLists");
  try {
    const session = await requireAuth();
    const profileId = new URL(request.url).searchParams.get("profileId");
    const [lists, current] = await Promise.all([
      listSavedLists(session.user.id),
      profileId && profileId.length <= 64
        ? savedProfileListId(session.user.id, profileId)
        : undefined,
    ]);
    return NextResponse.json(
      {
        data: {
          lists: lists.map((list) => ({
            id: list.id,
            name: list.name,
            shared: list.shareToken !== null,
          })),
          ...(current !== undefined ? { current } : {}),
        },
        error: null,
        message: null,
      },
      { status: 200 },
    );
  } catch (err) {
    return savedListFailure(err, t, "loadFailed");
  }
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.savedLists");
  try {
    const session = await requireAuth();
    const parsed = createSavedListSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return fail("validation_error", t("invalidName"), 400);
    }
    const list = await createSavedList(session.user.id, parsed.data.name);
    return NextResponse.json(
      {
        data: { id: list.id, name: list.name, shared: false },
        error: null,
        message: t("created"),
      },
      { status: 201 },
    );
  } catch (err) {
    return savedListFailure(err, t, "saveFailed");
  }
}
