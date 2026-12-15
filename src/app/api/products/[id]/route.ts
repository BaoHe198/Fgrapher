import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { SELLER_ROLES } from "@/lib/constants";
import { db } from "@/lib/db";
import { features } from "@/lib/features";
import { UploadVerificationError } from "@/lib/media/cloudinary";
import {
  productCategoryAllowedForRole,
  getProductSchema,
} from "@/lib/validations/product";
import { deleteProduct, updateProduct } from "@/services/products";

// Dormant while MARKETPLACE_ENABLED=false — see CLAUDE.md.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.products");
  if (!features.marketplaceEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  // The seller's own edit read: it returns inactive listings and images
  // still awaiting moderation, so only the seller gets it (audit
  // 16/11/2026; it used to need no sign-in at all). Shoppers read
  // /api/shop-products/[id], which filters both.
  try {
    const session = await requireAuth();
    const { id } = await params;
    const product = await db.product.findUnique({
      where: { id },
      include: { images: { orderBy: { order: "asc" } } },
    });

    // Someone else's listing answers exactly like a missing one, so ids
    // can't be probed.
    if (!product || product.deletedAt || product.userId !== session.user.id) {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("productNotFound") },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { data: product, error: null, message: null },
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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.products");
  if (!features.marketplaceEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const { id } = await params;
    const sellerRole = SELLER_ROLES.find((role) =>
      session.user.roles.includes(role),
    );
    if (!sellerRole) {
      return NextResponse.json(
        { data: null, error: "forbidden", message: t("sellerRoleRequired") },
        { status: 403 },
      );
    }

    const body = await request.json();
    const parsed = getProductSchema(
      await getTranslations("libServices.validation.product"),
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
    if (!productCategoryAllowedForRole(sellerRole, parsed.data.category)) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: t("categoryNotAllowed"),
        },
        { status: 400 },
      );
    }

    const product = await updateProduct(id, session.user.id, parsed.data);
    if (!product) {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("productNotFound") },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { data: product, error: null, message: t("updated") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof UploadVerificationError) {
      return NextResponse.json(
        {
          data: null,
          error: "invalid_upload",
          message: t("imagesUnverified"),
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

    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message: t("updateFailed"),
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.products");
  if (!features.marketplaceEnabled) {
    return NextResponse.json(
      { data: null, error: "not_found", message: t("notFound") },
      { status: 404 },
    );
  }

  try {
    const session = await requireAuth();
    const { id } = await params;

    const ok = await deleteProduct(id, session.user.id);
    if (!ok) {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("productNotFound") },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { data: null, error: null, message: t("deleted") },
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
      {
        data: null,
        error: "server_error",
        message: t("deleteFailed"),
      },
      { status: 500 },
    );
  }
}
