import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { PAID_ROLES } from "@/lib/constants";
import { db } from "@/lib/db";
import { tabTitle } from "@/lib/page-title";

import { VerificationForm } from "./verification-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accountFlows.onboarding.verification");
  return { title: tabTitle(t("chooseRoleTitle")) };
}

export default async function OnboardingVerificationPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const roleT = await getTranslations("role");
  // These two screens were hardcoded English inside the Vietnamese app.
  const t = await getTranslations(
    "accountFlows.onboarding.verification.picker",
  );
  const { role: roleParam } = await searchParams;

  const account = await db.user.findUnique({
    where: { id: session.user.id },
    select: { name: true },
  });
  const roles = await db.userRole.findMany({
    where: { userId: session.user.id, role: { in: PAID_ROLES } },
    select: {
      role: true,
      verificationStatus: true,
      verificationRejectedReason: true,
    },
    orderBy: { role: "asc" },
  });

  if (roles.length === 0) {
    return (
      <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <h1 className="text-display-md text-text-primary">
          {t("noRoleTitle")}
        </h1>
        <p className="text-body-md text-text-secondary">{t("noRoleBody")}</p>
        <Link
          href="/dashboard/settings/roles"
          className="text-text-link hover:underline"
        >
          {t("manageRoles")}
        </Link>
      </div>
    );
  }

  const selected = roles.find((r) => r.role === roleParam);

  if (!selected) {
    return (
      <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-5 px-6 py-16">
        <div className="flex flex-col gap-2 text-center">
          <h1 className="text-display-md text-text-primary">{t("title")}</h1>
          <p className="text-body-md text-text-secondary">{t("subtitle")}</p>
        </div>
        <div className="flex flex-col gap-2.5">
          {roles.map((r) => (
            <Link
              key={r.role}
              href={`/onboarding/verification?role=${r.role}`}
              className="flex items-center justify-between rounded-[var(--fg-radius-md)] border border-border-default p-4 hover:bg-bg-sunken"
            >
              <span className="text-body-md font-semibold! text-text-primary">
                {roleT(r.role)}
              </span>
              <span className="text-body-sm text-text-secondary">
                {t(`status.${r.verificationStatus}`)}
              </span>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  return (
    <VerificationForm
      role={selected.role}
      status={selected.verificationStatus}
      rejectedReason={selected.verificationRejectedReason}
      accountName={account?.name ?? null}
    />
  );
}
