import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { AuthError, requireAuth } from "@/lib/auth-helpers";

// Only an admin removes or changes a provider role (project owner,
// 18/12/2026) — verified or not. The account holder contacts support; the
// admin changes the role from the user's page, which runs the one
// implementation in services/role-change-requests.ts. CUSTOMER cannot be
// removed either, so this route refuses every role.
export async function DELETE() {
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
      { data: null, error: "server_error", message: t("removeFailed") },
      { status: 500 },
    );
  }
}
