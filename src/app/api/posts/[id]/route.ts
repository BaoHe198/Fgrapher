import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { features } from "@/lib/features";
import { deletePost, PostError } from "@/services/posts";
import { serviceErrorMessage } from "@/services/service-error-message";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.posts");
  if (!features.socialFeedEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const { id } = await params;
    await deletePost(id, session.user.id);
    return NextResponse.json(
      { data: null, error: null, message: t("removed") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof PostError) {
      return NextResponse.json(
        {
          data: null,
          error: "post_error",
          message: await serviceErrorMessage(err),
        },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { data: null, error: "server_error", message: t("removeFailed") },
      { status: 500 },
    );
  }
}
