import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { features } from "@/lib/features";
import { getRespondProductReviewSchema } from "@/lib/validations/product-review";
import {
  ProductReviewError,
  respondToProductReview,
  updateProductReviewResponse,
} from "@/services/product-reviews";
import { serviceErrorMessage } from "@/services/service-error-message";

// The shop's reply to a review of one of its Chợ F products — the
// counterpart of /api/reviews/[id]/respond for booking reviews: POST posts
// the one reply, PATCH edits it within 24 hours. Whether the caller owns the
// product is decided in services/product-reviews.ts, not here.
// Dormant while MARKETPLACE_ENABLED=false — see CLAUDE.md.

async function handle(
  request: Request,
  params: Promise<{ id: string }>,
  mode: "create" | "update",
) {
  // The reply wording is the booking reviews' own (apiMessages.reviews).
  const t = await getTranslations("apiMessages.reviews");
  if (!features.marketplaceEnabled) {
    const productT = await getTranslations("apiMessages.products");
    return NextResponse.json(
      { data: null, error: "not_found", message: productT("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const { id } = await params;
    const body: unknown = await request.json().catch(() => null);
    const parsed = getRespondProductReviewSchema(t).safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: parsed.error.issues[0]?.message ?? t("responseRequired"),
        },
        { status: 400 },
      );
    }

    const input = {
      reviewId: id,
      shopId: session.user.id,
      response: parsed.data.response,
    };
    const review =
      mode === "create"
        ? await respondToProductReview(input)
        : await updateProductReviewResponse(input);

    return NextResponse.json(
      {
        data: review,
        error: null,
        message: mode === "create" ? t("responsePosted") : t("responseUpdated"),
      },
      { status: mode === "create" ? 201 : 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof ProductReviewError) {
      return NextResponse.json(
        {
          data: null,
          error: "review_error",
          message: await serviceErrorMessage(err),
        },
        { status: err.status },
      );
    }
    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message:
          mode === "create"
            ? t("responsePostFailed")
            : t("responseUpdateFailed"),
      },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(request, params, "create");
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handle(request, params, "update");
}
