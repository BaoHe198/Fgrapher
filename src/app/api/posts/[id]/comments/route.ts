import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { features } from "@/lib/features";
import { getCreateCommentSchema } from "@/lib/validations/post";
import { addComment, listComments, PostError } from "@/services/posts";
import { serviceErrorMessage } from "@/services/service-error-message";

async function socialOff() {
  const t = await getTranslations("apiMessages.posts");
  return NextResponse.json(
    { data: null, error: "not_found", message: t("notFound") },
    { status: 404 },
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.posts");
  if (!features.socialFeedEnabled) return socialOff();
  const { id } = await params;
  try {
    const comments = await listComments(id);
    return NextResponse.json(
      { data: comments, error: null, message: null },
      { status: 200 },
    );
  } catch (err) {
    // listComments refuses a post that does not exist or is not public. With
    // no handler here that was an unhandled exception: a 500 for any wrong
    // or stale post id.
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
      { data: null, error: "server_error", message: t("commentsLoadFailed") },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.posts");
  if (!features.socialFeedEnabled) return socialOff();

  try {
    const session = await requireAuth();
    const { id } = await params;
    const body = await request.json();
    const parsed = getCreateCommentSchema(
      await getTranslations("libServices.validation.post"),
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

    const comment = await addComment({
      postId: id,
      userId: session.user.id,
      content: parsed.data.content,
    });

    return NextResponse.json(
      { data: comment, error: null, message: null },
      { status: 201 },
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
      { data: null, error: "server_error", message: t("commentFailed") },
      { status: 500 },
    );
  }
}
