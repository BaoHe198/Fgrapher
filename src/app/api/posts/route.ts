import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { auth } from "@/lib/auth";
import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { UploadVerificationError } from "@/lib/media/cloudinary";
import { features } from "@/lib/features";
import { createPostSchema } from "@/lib/validations/post";
import {
  countPendingPosts,
  createPost,
  type FeedFilter,
  listFeed,
  PostError,
} from "@/services/posts";
import { serviceErrorMessage } from "@/services/service-error-message";

// Dormant while SOCIAL_FEED_ENABLED=false — see CLAUDE.md.
async function socialOff() {
  const t = await getTranslations("apiMessages.posts");
  return NextResponse.json(
    { data: null, error: "not_found", message: t("notFound") },
    { status: 404 },
  );
}

export async function GET(request: Request) {
  if (!features.socialFeedEnabled) return socialOff();

  const { searchParams } = new URL(request.url);
  const tab =
    searchParams.get("tab") === "following" ? "following" : "discover";
  const requestedFilter = searchParams.get("filter");
  const filter: FeedFilter = ["posts", "portfolio", "bookings"].includes(
    requestedFilter ?? "",
  )
    ? (requestedFilter as FeedFilter)
    : "all";
  const session = await auth();

  const viewerId = session?.user?.id ?? null;
  const [result, pendingCount] = await Promise.all([
    listFeed({
      viewerId,
      tab,
      filter,
      cursor: searchParams.get("cursor"),
    }),
    viewerId ? countPendingPosts(viewerId) : Promise.resolve(0),
  ]);

  return NextResponse.json(
    {
      data: result.data,
      nextCursor: result.nextCursor,
      pendingCount,
      error: null,
      message: null,
    },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.posts");
  if (!features.socialFeedEnabled) return socialOff();

  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = createPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: t("invalidInput"),
        },
        { status: 400 },
      );
    }

    const post = await createPost({
      userId: session.user.id,
      caption: parsed.data.caption,
      media: parsed.data.media,
    });

    return NextResponse.json(
      { data: post, error: null, message: t("published") },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof UploadVerificationError) {
      return NextResponse.json(
        {
          data: null,
          error: "invalid_upload",
          message: t("mediaUnverified"),
        },
        { status: 400 },
      );
    }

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
      { data: null, error: "server_error", message: t("publishFailed") },
      { status: 500 },
    );
  }
}
