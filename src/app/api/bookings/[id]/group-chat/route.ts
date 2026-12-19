import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { openBookingGroup } from "@/services/booking-group-chat";
import { MessagingError } from "@/services/messaging";
import { serviceErrorMessage } from "@/services/service-error-message";

/**
 * "Nhóm trao đổi": the booking's group conversation, created the first
 * time one of its parties opens it (task 54). Answers with its id, which
 * the page then opens in the chat.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.conversations");
  try {
    const session = await requireAuth();
    const { id } = await params;
    const conversationId = await openBookingGroup(id, session.user.id);
    return NextResponse.json(
      { data: { id: conversationId }, error: null, message: null },
      { status: 200 },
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
      { data: null, error: "server_error", message: t("groupOpenFailed") },
      { status: 500 },
    );
  }
}
