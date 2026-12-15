import { getNewPasswordSchema } from "@/lib/validations/auth";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { completePasswordReset } from "@/services/password-reset";

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.auth");
  const validation = await getTranslations("libServices.validation.auth");
  const body = await request.json().catch(() => null);
  const parsed = z
    .object({
      token: z.string().min(1, t("resetLinkMissing")).max(256),
      password: getNewPasswordSchema(validation),
    })
    .safeParse(body, { error: () => t("invalidInput") });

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

  const { token, password } = parsed.data;
  const result = await completePasswordReset({ rawToken: token, password });

  if (result.status === "invalid") {
    return NextResponse.json(
      {
        data: null,
        error: "invalid_token",
        message: t("resetLinkInvalid"),
      },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { data: null, error: null, message: t("passwordUpdated") },
    { status: 200 },
  );
}
