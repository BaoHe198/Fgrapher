import { z } from "zod";
import { db } from "@/lib/db";
import { checkSharedRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth, requirePaidRole } from "@/lib/auth-helpers";
import {
  generateUploadSignature,
  isCloudinaryConfigured,
  uploadPolicyFor,
} from "@/lib/media/cloudinary";
import { canProposePlaces } from "@/services/places";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();

    const t = await getTranslations("apiMessages.uploads");
    const parsed = z
      .object({
        purpose: z.enum([
          "portfolio",
          "chat",
          "request",
          "booking",
          "account",
          "payment",
          "place",
        ]),
        kind: z.enum(["IMAGE", "VIDEO"]),
        bytes: z.number().int().positive(),
      })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: "invalid_upload", message: t("signatureFailed") },
        { status: 400 },
      );
    }
    const { purpose, kind, bytes } = parsed.data;
    const policy = uploadPolicyFor(purpose, kind);
    if (
      bytes > policy.maxBytes ||
      (kind === "VIDEO" && policy.resourceType !== "video")
    ) {
      return NextResponse.json(
        { data: null, error: "invalid_upload", message: t("signatureFailed") },
        { status: 400 },
      );
    }
    // One signature per file. The portfolio modal takes a whole album in one
    // go and has no file cap, so 30 would fail a 50-photo shoot from photo 31
    // on; portfolio is paid-role only (checked below), so it gets more room
    // and a counter of its own. Chat, receipts and references stay tight.
    const portfolio = purpose === "portfolio";
    const limit = await checkSharedRateLimit(
      `upload-signature:${portfolio ? "portfolio" : "other"}:${session.user.id}`,
      {
        max: portfolio ? 200 : 30,
        windowMs: 15 * 60 * 1000,
      },
    );
    if (!limit.allowed) {
      return NextResponse.json(
        {
          data: null,
          error: "too_many_requests",
          message: (await getTranslations("apiMessages.auth"))(
            "tooManyRequests",
          ),
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds) },
        },
      );
    }

    if (purpose === "place") {
      if (!(await canProposePlaces(session.user.id))) {
        return NextResponse.json(
          {
            data: null,
            error: "forbidden",
            message: (await getTranslations("apiMessages.places"))(
              "notAllowed",
            ),
          },
          { status: 403 },
        );
      }
    } else if (purpose === "portfolio") {
      await requirePaidRole(session.user.id);
    }

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        {
          data: null,
          error: "cloudinary_not_configured",
          message: (await getTranslations("apiMessages.uploads"))(
            "mediaNotConfigured",
          ),
        },
        { status: 503 },
      );
    }

    const data = generateUploadSignature(purpose, session.user.id, kind);
    await db.pendingCloudUpload.create({
      data: { publicId: data.publicId, resourceType: data.resourceType },
    });

    return NextResponse.json(
      { data, error: null, message: null },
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
        message: (await getTranslations("apiMessages.uploads"))(
          "signatureFailed",
        ),
      },
      { status: 500 },
    );
  }
}
