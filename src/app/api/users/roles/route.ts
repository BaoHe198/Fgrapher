import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";

import { requireAuth, AuthError } from "@/lib/auth-helpers";
import { db } from "@/lib/db";
import { features } from "@/lib/features";
import { PAID_ROLES } from "@/lib/constants";
import { getUpdateRolesSchema } from "@/lib/validations/user";
import { assignFreePlan } from "@/services/subscription";

export async function POST(request: Request) {
  const t = await getTranslations("apiMessages.roles");
  try {
    const session = await requireAuth();

    const body = await request.json();
    const parsed = getUpdateRolesSchema(
      await getTranslations("libServices.validation.user"),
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

    // updateRolesSchema cannot read the runtime feature flag, so enforce
    // product-only shop roles here as well as hiding them in the UI.
    if (
      !features.marketplaceEnabled &&
      parsed.data.roles.includes("CAMERA_SHOP")
    ) {
      return NextResponse.json(
        {
          data: null,
          error: "validation_error",
          message: t("invalidRole"),
        },
        { status: 400 },
      );
    }

    // One provider role per account, and only an admin changes it (project
    // owner, 18/12/2026). parsed.data.roles is capped to at most 1 by the
    // schema; what this route can still do is give a customer-only account
    // its first provider role. An account that already holds a different
    // one — active or not, verified or not — is refused: that would be a
    // change, which goes through support and the admin's user page.
    const requestedPaidRole = parsed.data.roles[0] as string | undefined;
    if (requestedPaidRole) {
      const existingPaidRole = await db.userRole.findFirst({
        where: {
          userId: session.user.id,
          role: {
            in: PAID_ROLES,
            not: requestedPaidRole as (typeof PAID_ROLES)[number],
          },
        },
        select: { role: true },
      });
      if (existingPaidRole) {
        return NextResponse.json(
          {
            data: null,
            error: "admin_only",
            message: t("roleChangeAdminOnly"),
          },
          { status: 403 },
        );
      }
    }

    // CUSTOMER is always active, regardless of what the client sends.
    // A model accepts the content guidelines before the role exists —
    // registration has always asked (registerSchema), this route never did,
    // so registering as a customer and adding the role afterwards skipped
    // it. Once recorded on the role it is not asked again.
    let guidelinesAcceptedNow = false;
    if (parsed.data.roles.includes("MODEL")) {
      const existingModel = await db.userRole.findUnique({
        where: { userId_role: { userId: session.user.id, role: "MODEL" } },
        select: { contentGuidelinesAcceptedAt: true },
      });
      if (!existingModel?.contentGuidelinesAcceptedAt) {
        if (parsed.data.acceptedContentGuidelines !== true) {
          return NextResponse.json(
            {
              data: null,
              error: "guidelines_required",
              message: t("modelGuidelinesRequired"),
            },
            { status: 400 },
          );
        }
        guidelinesAcceptedNow = true;
      }
    }

    const roles = Array.from(
      new Set([...parsed.data.roles, "CUSTOMER" as const]),
    );

    // A paid role starts inactive, exactly as at registration, and an
    // existing one keeps whatever state it has: only a plan turns it on
    // (assignManualPlan, via assignFreePlan below or a payment). This used
    // to set active: true unconditionally, so once charging starts a
    // provider whose plan had expired could switch their role back on here
    // without paying (audit 16/11/2026).
    const userRoles = await db.$transaction(
      roles.map((role) => {
        const paid = (PAID_ROLES as string[]).includes(role);
        return db.userRole.upsert({
          where: { userId_role: { userId: session.user.id, role } },
          create: {
            userId: session.user.id,
            role,
            active: !paid,
            ...(role === "MODEL" && guidelinesAcceptedNow
              ? { contentGuidelinesAcceptedAt: new Date() }
              : {}),
          },
          update: {
            ...(paid ? {} : { active: true }),
            ...(role === "MODEL" && guidelinesAcceptedNow
              ? { contentGuidelinesAcceptedAt: new Date() }
              : {}),
          },
        });
      }),
    );

    // Mirrors /api/auth/register's own assignFreePlan call (CLAUDE.md's
    // Stripe ban — no VN merchant account, so BILLING_ENABLED=false and
    // plans go out free instead of through Checkout). Registration was
    // the only place this ran, so activating a paid role afterward
    // through this route left it with an `active` UserRole but no
    // Subscription row at all — permanently blocked by every
    // subscription-gated feature (SubscriptionGate, requirePaidRole),
    // with no admin action expected to unblock it.
    const paidRoles = roles.filter((role) =>
      (PAID_ROLES as string[]).includes(role),
    );
    // See src/lib/features.ts's freeRoleGrantEnabled comment — kept in
    // sync with /api/auth/register's identical check.
    if (
      !features.billingEnabled &&
      features.freeRoleGrantEnabled &&
      paidRoles.length > 0
    ) {
      await assignFreePlan(session.user.id, paidRoles);
    }

    // A paid role can come out of this still inactive: once a payment
    // method is on, a role whose plan has run out is not given another free
    // one (assignFreePlan), and with free-granting switched off no role is.
    // Say so, so the screen sends them to pay instead of reporting the role
    // as switched on.
    const awaitingPlan =
      paidRoles.length > 0
        ? (
            await db.userRole.findMany({
              where: {
                userId: session.user.id,
                role: { in: paidRoles },
                active: false,
              },
              select: { role: true },
            })
          ).map((r) => r.role)
        : [];

    return NextResponse.json(
      {
        data: { roles: userRoles.map((r) => r.role), awaitingPlan },
        error: null,
        message: awaitingPlan.length > 0 ? t("awaitingPlan") : t("saved"),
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
      { data: null, error: "server_error", message: t("saveFailed") },
      { status: 500 },
    );
  }
}
