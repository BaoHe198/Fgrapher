import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { getSendMessageSchema } from "@/lib/validations/message";
import { MessagingError, sendMessage } from "@/services/messaging";
import { serviceErrorMessage } from "@/services/service-error-message";

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.messages");
  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = getSendMessageSchema(
      await getTranslations("libServices.validation.message"),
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

    const message = await sendMessage({
      senderId: session.user.id,
      ...parsed.data,
    });

    return NextResponse.json(
      { data: message, error: null, message: null },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof MessagingError) {
      return NextResponse.json(
        {
          data: null,
          error: "messaging_error",
          message: await serviceErrorMessage(err),
        },
        { status: err.status },
      );
    }

    return NextResponse.json(
      { data: null, error: "server_error", message: t("sendFailed") },
      { status: 500 },
    );
  }
}
