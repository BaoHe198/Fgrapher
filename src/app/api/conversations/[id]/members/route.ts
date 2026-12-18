import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { addGroupMemberSchema } from "@/lib/validations/message";
import {
  addBookingGroupMember,
  getBookingGroup,
} from "@/services/booking-group-chat";
import { MessagingError } from "@/services/messaging";
import { serviceErrorMessage } from "@/services/service-error-message";

async function errorResponse(err: unknown, fallback: string) {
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
    { data: null, error: "server_error", message: fallback },
    { status: 500 },
  );
}

/** A booking group's members (names and pictures only) and what the viewer may do. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.conversations");
  try {
    const session = await requireAuth();
    const { id } = await params;
    const group = await getBookingGroup(id, session.user.id);
    return NextResponse.json(
      { data: group, error: null, message: null },
      { status: 200 },
    );
  } catch (err) {
    return errorResponse(err, t("groupLoadFailed"));
  }
}

/** Adds one person to a booking group: by exact email, or a booked provider. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.conversations");
  try {
    const session = await requireAuth();
    const { id } = await params;
    const parsed = addGroupMemberSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: "validation_error", message: t("memberInvalid") },
        { status: 400 },
      );
    }
    const added = await addBookingGroupMember({
      conversationId: id,
      actorId: session.user.id,
      ...parsed.data,
    });
    return NextResponse.json(
      { data: added, error: null, message: t("memberAdded") },
      { status: 201 },
    );
  } catch (err) {
    return errorResponse(err, t("memberAddFailed"));
  }
}
