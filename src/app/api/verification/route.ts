import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { getRequestMeta } from "@/lib/request-meta";
import { getSubmitVerificationSchema } from "@/lib/validations/verification";
import { serviceErrorMessage } from "@/services/service-error-message";
import { submitVerification, VerificationError } from "@/services/verification";

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.verification");
  try {
    const session = await requireAuth();

    const body = await request.json();
    const parsed = getSubmitVerificationSchema(
      await getTranslations("libServices.validation.verification"),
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

    const { ipAddress, userAgent } = getRequestMeta(request);

    const {
      role,
      idNumber,
      idFrontUrl,
      idFrontPublicId,
      idBackUrl,
      idBackPublicId,
      selfieUrl,
      selfiePublicId,
      legalEntityType,
      businessDocUrl,
      businessDocPublicId,
    } = parsed.data;
    const userRole = await submitVerification({
      userId: session.user.id,
      role,
      legalEntityType,
      businessDocUrl,
      businessDocPublicId,
      idNumber,
      idFrontUrl,
      idFrontPublicId,
      idBackUrl,
      idBackPublicId,
      selfieUrl,
      selfiePublicId,
      ipAddress,
      userAgent,
    });

    return NextResponse.json(
      { data: userRole, error: null, message: t("submitted") },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof VerificationError) {
      return NextResponse.json(
        {
          data: null,
          error: "invalid_state",
          message: await serviceErrorMessage(err),
        },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        data: null,
        error: "server_error",
        message: t("submitFailed"),
      },
      { status: 500 },
    );
  }
}
