import { serviceKindAllowedForRole } from "@/lib/constants/service-matrix";
import { NextResponse } from "next/server";

import { revalidatePublicProfile } from "@/lib/cache";
import { ownPhotoIds } from "@/services/own-media";
import { syncProfileServiceKinds } from "@/services/profile-service-kinds";
import {
  AuthError,
  requireActiveSubscription,
  requireAuth,
} from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { PROVIDER_ROLES } from "@/lib/constants";
import { updateServiceSchema } from "@/lib/validations/service";

async function assertOwnedService(id: string, userId: string) {
  const service = await db.service.findUnique({
    where: { id },
    include: { profile: { select: { userId: true, role: true } } },
  });
  return service &&
    service.profile.userId === userId &&
    PROVIDER_ROLES.includes(service.profile.role)
    ? service
    : null;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const owned = await assertOwnedService(id, session.user.id);
    if (!owned) {
      return NextResponse.json(
        { data: null, error: "not_found", message: "Service not found" },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateServiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: parsed.error.issues[0]?.message ?? "Invalid input",
        },
        { status: 400 },
      );
    }

    if (
      !serviceKindAllowedForRole(
        owned.profile.role,
        parsed.data.kind ?? owned.kind,
      )
    ) {
      return NextResponse.json(
        {
          data: null,
          error: "forbidden",
          message: "This role cannot offer that service",
        },
        { status: 403 },
      );
    }
    await requireActiveSubscription(session.user.id, owned.profile.role);

    if (
      parsed.data.coverMediaId &&
      !(await ownPhotoIds(owned.profileId, [parsed.data.coverMediaId])).has(
        parsed.data.coverMediaId,
      )
    ) {
      return NextResponse.json(
        { data: null, error: "not_found", message: "Photo not found" },
        { status: 404 },
      );
    }

    const service = await db.service.update({
      where: { id },
      data: parsed.data,
    });

    // Deactivating or retyping a package changes what the profile offers,
    // and search filters on the copy held on Profile.serviceKinds.
    await syncProfileServiceKinds(owned.profileId);
    await revalidatePublicProfile(session.user.id);

    return NextResponse.json(
      { data: service, error: null, message: "Service updated" },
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
        message: "Failed to update service",
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireAuth();
    const { id } = await params;

    const owned = await assertOwnedService(id, session.user.id);
    if (!owned) {
      return NextResponse.json(
        { data: null, error: "not_found", message: "Service not found" },
        { status: 404 },
      );
    }

    await db.service.delete({ where: { id } });

    await revalidatePublicProfile(session.user.id);

    return NextResponse.json(
      { data: null, error: null, message: "Service deleted" },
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
        message: "Failed to delete service",
      },
      { status: 500 },
    );
  }
}
