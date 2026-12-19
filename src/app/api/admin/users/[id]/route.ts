import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { logAdminAction, requireAdmin } from "@/lib/admin";
import { AuthError } from "@/lib/auth-helpers";
import { adminUserActionSchema } from "@/lib/validations/admin";
import {
  addViolationPoint,
  clearViolationPoints,
  getAdminUserDetail,
  softDeleteAdminUser,
  suspendUser,
  unsuspendUser,
  updateAdminNotes,
  verifyUser,
} from "@/services/admin";
import {
  adminChangeProviderRole,
  roleChangeErrorMessage,
  RoleChangeRequestError,
} from "@/services/role-change-requests";
import { assignManualPlan } from "@/services/subscription";
import {
  AccountRestoreError,
  restoreClosedAccount,
} from "@/services/closed-accounts";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.admin");
  try {
    await requireAdmin();
    const { id } = await params;

    const user = await getAdminUserDetail(id);
    if (!user) {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("userNotFound") },
        { status: 404 },
      );
    }

    return NextResponse.json(
      { data: user, error: null, message: null },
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
      { data: null, error: "server_error", message: t("userLoadFailed") },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.admin");
  try {
    const session = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = adminUserActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: "validation_error", message: t("invalidAction") },
        { status: 400 },
      );
    }

    let details: Record<string, unknown> = parsed.data;
    // Every branch performs its action and the response is then read back
    // through getAdminUserDetail: the helpers return the raw row (password
    // hash included), which used to be sent to the browser as it was.
    switch (parsed.data.action) {
      case "suspend":
        await suspendUser({
          userId: id,
          reason: parsed.data.reason,
          until: parsed.data.until ? new Date(parsed.data.until) : undefined,
        });
        break;
      case "unsuspend":
        await unsuspendUser(id);
        break;
      case "verify":
        await verifyUser(id);
        break;
      case "delete":
        await softDeleteAdminUser(id);
        break;
      case "restore":
        await restoreClosedAccount({ userId: id, adminId: session.user.id });
        break;
      case "notes":
        await updateAdminNotes(id, parsed.data.notes);
        break;
      case "add_violation":
        await addViolationPoint({
          userId: id,
          adminId: session.user.id,
          reason: parsed.data.reason,
        });
        break;
      case "clear_violations":
        await clearViolationPoints({
          userId: id,
          adminId: session.user.id,
          reason: parsed.data.reason,
        });
        break;
      case "assign_plan":
        await assignManualPlan({
          userId: id,
          role: parsed.data.role,
          plan: parsed.data.plan,
          expiresAt: new Date(parsed.data.expiresAt),
        });
        break;
      case "change_role": {
        const { fromRole } = await adminChangeProviderRole({
          userId: id,
          toRole: parsed.data.toRole,
          adminId: session.user.id,
        });
        details = { ...parsed.data, fromRole };
        break;
      }
    }
    const user = await getAdminUserDetail(id);

    await logAdminAction({
      adminId: session.user.id,
      action: parsed.data.action,
      targetType: "user",
      targetId: id,
      details,
    });

    return NextResponse.json(
      { data: user, error: null, message: t("updated") },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }
    if (err instanceof RoleChangeRequestError) {
      return NextResponse.json(
        {
          data: null,
          error: err.message,
          message: roleChangeErrorMessage(t, err),
        },
        { status: 400 },
      );
    }
    if (err instanceof AccountRestoreError) {
      return NextResponse.json(
        {
          data: null,
          error: err.reason,
          message: t(`restoreBlocked.${err.reason}`),
        },
        { status: err.reason === "not_found" ? 404 : 400 },
      );
    }

    return NextResponse.json(
      { data: null, error: "server_error", message: t("userUpdateFailed") },
      { status: 500 },
    );
  }
}
