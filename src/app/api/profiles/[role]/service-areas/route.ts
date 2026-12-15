import { Role } from "@prisma/client";
import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { revalidatePublicProfile } from "@/lib/cache";
import { AuthError, requireAuth } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { updateServiceAreasSchema } from "@/lib/validations/profile";

// Prompt B4, VIỆC 3 — "chọn thêm nhiều tỉnh phục vụ" beyond a profile's
// primary Profile.provinceId. A separate route rather than folded into
// PATCH /api/profiles/[role]: ProfileServiceArea is a join table, not a
// scalar column, so it doesn't fit that route's generic
// db.profile.upsert(parsed.data) pattern.

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ role: string }> },
) {
  const t = await getTranslations("apiMessages.serviceAreas");
  try {
    const session = await requireAuth();
    const { role } = await params;

    if (!(Object.values(Role) as string[]).includes(role)) {
      return NextResponse.json(
        { data: null, error: "invalid_role", message: t("unknownRole") },
        { status: 400 },
      );
    }
    if (!session.user.roles.includes(role as Role)) {
      return NextResponse.json(
        { data: null, error: "forbidden", message: t("noRole") },
        { status: 403 },
      );
    }

    const body = await request.json();
    const parsed = updateServiceAreasSchema.safeParse(body);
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

    const profile = await db.profile.findUnique({
      where: { userId_role: { userId: session.user.id, role: role as Role } },
      select: { id: true, provinceId: true },
    });
    if (!profile) {
      return NextResponse.json(
        {
          data: null,
          error: "not_found",
          message: t("profileMissing"),
        },
        { status: 404 },
      );
    }

    // This panel chooses the EXTRA provinces a provider covers. The one
    // their profile is based in is not theirs to remove here — it is set by
    // the address on the profile, it is what /browse and Fmap already place
    // them in, and dropping it would put the two back out of step (QA-03).
    // It is always re-added, flagged isPrimary so a later address change can
    // tell it apart from a province the provider picked deliberately.
    const extraProvinceIds = Array.from(
      new Set(parsed.data.provinceIds),
    ).filter((id) => id !== profile.provinceId);
    const provinceIds = profile.provinceId
      ? [profile.provinceId, ...extraProvinceIds]
      : extraProvinceIds;

    // Replace-the-set, not a diff — this route always receives the full
    // desired list from the client (a multi-select), so a delete-then-
    // create in one transaction is simpler and just as correct as a diff.
    await db.$transaction([
      db.profileServiceArea.deleteMany({ where: { profileId: profile.id } }),
      ...(provinceIds.length > 0
        ? [
            db.profileServiceArea.createMany({
              data: provinceIds.map((provinceId) => ({
                profileId: profile.id,
                provinceId,
                isPrimary: provinceId === profile.provinceId,
              })),
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);

    // Service areas widen/narrow which province searches surface this
    // provider (searchProfiles matches on serviceAreas).
    await revalidatePublicProfile(session.user.id);

    return NextResponse.json(
      { data: { provinceIds }, error: null, message: t("updated") },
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
