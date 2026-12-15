import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { logAdminAction, requireAdmin } from "@/lib/admin";
import { AuthError } from "@/lib/auth-helpers";
import { resolveReportSchema } from "@/lib/validations/admin";
import { resolveReport } from "@/services/admin";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("apiMessages.admin");
  try {
    const session = await requireAdmin();
    const { id } = await params;
    const body = await request.json();
    const parsed = resolveReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { data: null, error: "validation_error", message: t("invalidInput") },
        { status: 400 },
      );
    }

    const result = await resolveReport({
      reportId: id,
      adminId: session.user.id,
      ...parsed.data,
    });
    if (result.outcome === "not_found") {
      return NextResponse.json(
        { data: null, error: "not_found", message: t("reportNotFound") },
        { status: 404 },
      );
    }
    if (result.outcome === "already_closed") {
      return NextResponse.json(
        {
          data: null,
          error: "report_already_closed",
          message: t("reportAlreadyClosed"),
        },
        { status: 409 },
      );
    }
    const { report } = result;

    await logAdminAction({
      adminId: session.user.id,
      action: `report_${parsed.data.status.toLowerCase()}`,
      targetType: "report",
      targetId: id,
      details: parsed.data,
    });

    return NextResponse.json(
      { data: report, error: null, message: t("reportUpdated") },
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
      { data: null, error: "server_error", message: t("reportUpdateFailed") },
      { status: 500 },
    );
  }
}
