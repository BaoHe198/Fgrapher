import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { features } from "@/lib/features";
import { createProductReviewSchema } from "@/lib/validations/product-review";
import {
  createProductReview,
  listProductReviews,
  ProductReviewError,
} from "@/services/product-reviews";
import { serviceErrorMessage } from "@/services/service-error-message";

// Dormant while MARKETPLACE_ENABLED=false — see CLAUDE.md.
async function marketplaceOff() {
  const t = await getTranslations("apiMessages.products");
  return NextResponse.json(
    { data: null, error: "not_found", message: t("notFound") },
    { status: 404 },
  );
}

export async function GET(request: Request) {
  const t = await getTranslations("apiMessages.products");
  if (!features.marketplaceEnabled) return marketplaceOff();

  const productId = new URL(request.url).searchParams.get("productId");
  if (!productId) {
    return NextResponse.json(
      {
        data: null,
        error: "validation_error",
        message: t("productIdRequired"),
      },
      { status: 400 },
    );
  }

  const reviews = await listProductReviews(productId);
  return NextResponse.json(
    { data: reviews, error: null, message: null },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.products");
  if (!features.marketplaceEnabled) return marketplaceOff();

  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = createProductReviewSchema.safeParse(body);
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

    const review = await createProductReview({
      ...parsed.data,
      reviewerId: session.user.id,
    });

    return NextResponse.json(
      { data: review, error: null, message: t("reviewPosted") },
      { status: 201 },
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
      { data: null, error: "server_error", message: t("reviewFailed") },
      { status: 500 },
    );
  }
}
