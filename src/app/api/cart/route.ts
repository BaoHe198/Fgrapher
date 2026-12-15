import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { features } from "@/lib/features";
import { getAddToCartSchema } from "@/lib/validations/marketplace";
import {
  addToCart,
  CartError,
  cartErrorMessage,
  getCart,
} from "@/services/marketplace";

// Dormant while MARKETPLACE_ENABLED=false — see CLAUDE.md.
export async function GET() {
  const t = await getTranslations("apiMessages.cart");
  if (!features.marketplaceEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const items = await getCart(session.user.id);

    return NextResponse.json(
      { data: items, error: null, message: null },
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
      { data: null, error: "server_error", message: t("loadFailed") },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.cart");
  if (!features.marketplaceEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = getAddToCartSchema(
      await getTranslations("libServices.validation.marketplace"),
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

    const item = await addToCart({
      userId: session.user.id,
      productId: parsed.data.productId,
      quantity: parsed.data.quantity,
      type: parsed.data.type,
      rentalStart: parsed.data.rentalStart
        ? new Date(parsed.data.rentalStart)
        : undefined,
      rentalEnd: parsed.data.rentalEnd
        ? new Date(parsed.data.rentalEnd)
        : undefined,
    });

    return NextResponse.json(
      { data: item, error: null, message: t("added") },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof CartError) {
      return NextResponse.json(
        {
          data: null,
          error: "cart_error",
          // Lets "Mua ngay" tell "already in your cart" from a real failure.
          code: err.code ?? null,
          message: await cartErrorMessage(err),
        },
        { status: err.status },
      );
    }

    return NextResponse.json(
      { data: null, error: "server_error", message: t("addFailed") },
      { status: 500 },
    );
  }
}
