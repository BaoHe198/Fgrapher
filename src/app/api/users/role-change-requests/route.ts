import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { requireAuth, AuthError } from "@/lib/auth-helpers";

// Only an admin changes a provider role (project owner, 18/12/2026): the
// account holder contacts support and the admin changes it from the user's
// page. No new request is taken here; requests already waiting stay
// reviewable at /admin/role-change-requests.
export async function POST() {
  const t = await getTranslations("apiMessages.roles");
  try {
    await requireAuth();
    return NextResponse.json(
      {
        data: null,
        error: "admin_only",
        message: t("roleChangeAdminOnly"),
      },
      { status: 403 },
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { data: null, error: "unauthorized", message: err.message },
        { status: err.status },
      );
    }

    return NextResponse.json(
      { data: null, error: "server_error", message: t("changeRequestFailed") },
      { status: 500 },
    );
  }
}
