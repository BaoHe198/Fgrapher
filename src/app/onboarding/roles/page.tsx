import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { RoleSelectionForm } from "@/components/forms/role-selection-form";
import { auth } from "@/lib/auth";
import { rolePricesVnd } from "@/lib/constants/plans";
import { features } from "@/lib/features";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accountFlows.onboarding.roles");
  return { title: `${t("title")} — Fgrapher` };
}

export default async function OnboardingRolesPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  // The heading and the line under it were written into this file in
  // English while their translations sat unused in the catalogue, so the
  // page read "How will you use Fgrapher?" to a Vietnamese visitor.
  const t = await getTranslations("accountFlows.onboarding.roles");

  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col justify-center px-6 py-16">
      <div className="space-y-8">
        <div className="space-y-2 text-center">
          <h1 className="text-display-md text-balance text-text-primary">
            {t("title")}
          </h1>
          <p className="mx-auto max-w-lg text-text-secondary">
            {t("subtitle")}
          </p>
        </div>

        <RoleSelectionForm
          rolePrices={rolePricesVnd()}
          marketplaceEnabled={features.marketplaceEnabled}
        />
      </div>
    </div>
  );
}
