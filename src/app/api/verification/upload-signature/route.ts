import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { checkSharedRateLimit } from "@/lib/rate-limit";
import {
  generateKycUploadSignature,
  isCloudinaryConfigured,
} from "@/lib/media/cloudinary";

export async function POST() {
  try {
    const session = await requireAuth();

    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        {
          data: null,
          error: "cloudinary_not_configured",
          message: (await getTranslations("apiMessages.uploads"))(
            "documentsNotConfigured",
          ),
        },
        { status: 503 },
      );
    }

    // One signature per document: at most four per submission (front,
    // back, selfie, business paper), so 16 allows a few retries.
    const limit = await checkSharedRateLimit(
      `kyc-signature:${session.user.id}`,
      { max: 16, windowMs: 15 * 60 * 1000 },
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

    const data = generateKycUploadSignature(session.user.id);
    // "kyc" tells the clean-up cron to check the identity-document columns
    // and to delete with Cloudinary's authenticated delivery type.
    await db.pendingCloudUpload.create({
      data: { publicId: data.publicId, resourceType: "kyc" },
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
