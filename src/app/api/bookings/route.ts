import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { getCreateBookingSchema } from "@/lib/validations/booking";
import { isProviderRoleSet } from "@/services/dashboard";
import {
  BookingActionError,
  bookingErrorMessage,
  createBooking,
  listBookings,
  type BookingTab,
} from "@/services/bookings";

const VALID_TABS: BookingTab[] = [
  "ALL",
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
];

export async function GET(request: Request) {
  const t = await getTranslations("apiMessages.bookings");
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);

    const statusParam = searchParams.get("status")?.toUpperCase() ?? "ALL";
    const tab = VALID_TABS.includes(statusParam as BookingTab)
      ? (statusParam as BookingTab)
      : "ALL";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);

    const result = await listBookings({
      userId: session.user.id,
      // side=sent: a provider looking at the bookings they made themselves.
      isProvider:
        isProviderRoleSet(session.user.roles) &&
        searchParams.get("side") !== "sent",
      tab,
      page,
    });

    return NextResponse.json(
      {
        data: result.bookings,
        error: null,
        message: null,
        total: result.total,
        page: result.page,
        totalPages: result.totalPages,
        counts: result.counts,
      },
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
      { data: null, error: "server_error", message: t("listLoadFailed") },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.bookings");
  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = getCreateBookingSchema(
      await getTranslations("libServices.validation.booking"),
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

    const booking = await createBooking(session.user.id, parsed.data);

    return NextResponse.json(
      {
        data: {
          id: booking.id,
          providerZaloUrl: booking.providerZaloUrl,
        },
        error: null,
        message: t("requestSent"),
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof BookingActionError) {
      return NextResponse.json(
        {
          data: null,
          error: "booking_error",
          message: await bookingErrorMessage(err),
        },
        { status: err.status },
      );
    }

    return NextResponse.json(
      { data: null, error: "server_error", message: t("createFailed") },
      { status: 500 },
    );
  }
}
