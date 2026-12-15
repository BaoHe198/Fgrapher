import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";

import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-lock";
import { omitPrivateProfileFields } from "@/lib/privacy/profile-privacy";

const saveSchema = z.object({ profileId: z.string().min(1) });

export async function GET() {
  const t = await getTranslations("apiMessages.savedProfiles");
  try {
    const session = await requireAuth();

    // SavedProfile.profileId isn't a Prisma relation (no @relation declared
    // on the model), so resolve the actual profiles in a second query.
    const saved = await db.savedProfile.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
    });

    const profiles = await db.profile.findMany({
      where: {
        id: { in: saved.map((s) => s.profileId) },
        isPublished: true,
        user: { deletedAt: null, isSuspended: false },
      },
      include: {
        user: {
          select: { username: true, name: true, firstName: true, avatar: true },
        },
      },
    });

    // Saving a public profile does not count as a booking. Keep the private
    // street address and post-booking Zalo contact out of this legacy list.
    // Nor the coordinates: they are the geocoded private address, shown
    // elsewhere only blurred (Fmap) or rounded server-side (profile page).
    // This list returned them exact to any signed-in user (audit 16/11/2026).
    const publicProfiles = profiles.map((profile) => {
      const { latitude, longitude, geocodeAddressHash, ...rest } =
        omitPrivateProfileFields(profile);
      void latitude;
      void longitude;
      void geocodeAddressHash;
      return rest;
    });

    return NextResponse.json(
      { data: publicProfiles, error: null, message: null },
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
        message: t("loadFailed"),
      },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.savedProfiles");
  try {
    const session = await requireAuth();
    const body = await request.json();
    const parsed = saveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: "validation_error", message: t("invalidInput") },
        { status: 400 },
      );
    }

    await db.savedProfile
      .upsert({
        where: {
          userId_profileId: {
            userId: session.user.id,
            profileId: parsed.data.profileId,
          },
        },
        create: { userId: session.user.id, profileId: parsed.data.profileId },
        update: {},
      })
      // Two presses at once: both saw no row, one insert won. The row the
      // loser wanted is there, which is all this call promises.
      .catch((error: unknown) => {
        if (!isUniqueViolation(error)) throw error;
      });

    return NextResponse.json(
      { data: null, error: null, message: t("saved") },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    return NextResponse.json(
      { data: null, error: "server_error", message: t("saveFailed") },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const t = await getTranslations("apiMessages.savedProfiles");
  try {
    const session = await requireAuth();
    const { searchParams } = new URL(request.url);
    const profileId = searchParams.get("profileId");
    if (!profileId) {
      return NextResponse.json(
        { data: null, error: "validation_error", message: t("invalidInput") },
        { status: 400 },
      );
    }

    await db.savedProfile.deleteMany({
      where: { userId: session.user.id, profileId },
    });

    return NextResponse.json(
      { data: null, error: null, message: t("removed") },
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
        message: t("removeFailed"),
      },
      { status: 500 },
    );
  }
}
