import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { getUpdateReviewSchema } from "@/lib/validations/review";
import { ReviewError, updateReview } from "@/services/reviews";
import { serviceErrorMessage } from "@/services/service-error-message";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.reviews");
  const tv = await getTranslations("libServices.validation.review");
  try {
    const session = await requireAuth();
    const { id } = await params;
    const body = await request.json();
    const parsed = getUpdateReviewSchema(tv).safeParse(body, {
      error: () => t("invalidInput"),
    });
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

    const review = await updateReview({
      reviewId: id,
      userId: session.user.id,
      ...parsed.data,
    });

    return NextResponse.json(
      { data: review, error: null, message: t("updated") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof ReviewError) {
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
      { data: null, error: "server_error", message: t("updateFailed") },
      { status: 500 },
    );
  }
}
