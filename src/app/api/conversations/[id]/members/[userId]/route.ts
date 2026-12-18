import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { removeBookingGroupMember } from "@/services/booking-group-chat";
import { MessagingError } from "@/services/messaging";
import { serviceErrorMessage } from "@/services/service-error-message";

/**
 * Takes a member out of a booking group, or — when it is the caller's own
 * id — leaves it.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> },
) {
  const t = await getTranslations("apiMessages.conversations");
  try {
    const session = await requireAuth();
    const { id, userId } = await params;
    await removeBookingGroupMember({
      conversationId: id,
      actorId: session.user.id,
      targetId: userId,
    });
    return NextResponse.json(
      { data: null, error: null, message: t("memberRemoved") },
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
      { data: null, error: "server_error", message: t("memberRemoveFailed") },
      { status: 500 },
    );
  }
}
