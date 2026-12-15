import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { CURRENT_POLICY_VERSION } from "@/lib/constants";
import { writeCookieConsent } from "@/lib/privacy/cookie-consent-server";
import { getRequestMeta } from "@/lib/request-meta";
import { updateConsentSchema } from "@/lib/validations/compliance";
import { recordConsent } from "@/services/compliance";

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.consent");
  try {
    const session = await requireAuth();

    const body = await request.json();
    const parsed = updateConsentSchema.safeParse(body);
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

    const { ipAddress, userAgent } = getRequestMeta(request);

    const record = await recordConsent({
      userId: session.user.id,
      purpose: parsed.data.purpose,
      granted: parsed.data.granted,
      policyVersion: CURRENT_POLICY_VERSION,
      ipAddress,
      userAgent,
    });

    // The ANALYTICS switch here and the cookie banner are the same choice;
    // keep this browser's cookie in step so the two never disagree.
    if (parsed.data.purpose === "ANALYTICS") {
      await writeCookieConsent(parsed.data.granted);
    }

    return NextResponse.json(
      { data: record, error: null, message: t("updated") },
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
        message: t("updateFailed"),
      },
      { status: 500 },
    );
  }
}
