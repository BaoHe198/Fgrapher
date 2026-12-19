import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { rolePricesVnd } from "@/lib/constants/plans";
import { features, isAnyPaymentMethodEnabled } from "@/lib/features";
import { getBillingOverview } from "@/services/subscription";
import { tabTitle } from "@/lib/page-title";

import { BillingSettingsContent } from "./billing-settings-content";
import { LocalPaymentsContent } from "./local-payments-content";

export async function generateMetadata(): Promise<Metadata> {
  const [t, sectionT] = await Promise.all([
    getTranslations("dashboardSettings.nav"),
    getTranslations("dashboardSettings.layout"),
  ]);
  return { title: tabTitle(t("billing"), sectionT("title")) };
}

export default async function BillingSettingsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  // A plan belongs to a provider or shop role. An account without one has
  // no Billing tab (settings-nav.tsx), so on this page no tab was marked;
  // it goes to the settings it does have. "Has one" includes a role whose
  // plan has run out: the session lists active roles only, and this page
  // is where a lapsed provider pays to come back — the "plan ended" email
  // links here.
  const userRoles = await getBillingOverview(session.user.id);
  const hasPlan =
    userRoles.length > 0 ||
    session.user.roles.some((role) => role !== "CUSTOMER" && role !== "ADMIN");
  if (!hasPlan) {
    redirect("/dashboard/settings");
  }

  // Dormant while BILLING_ENABLED=false — see CLAUDE.md. Falls through to
  // the local-rail picker below whenever MoMo, ZaloPay or bank transfer is
  // on; only shows this flat message when every payment method is off.
  if (!isAnyPaymentMethodEnabled()) {
    const t = await getTranslations("dashboardSettings.billing");
    // Free plans renew themselves while nothing can be paid, so a role that
    // is no longer active here had a plan an admin assigned with an end
    // date. "Free, nothing to do" would contradict the "plan ended" email it
    // was sent; the way back is support, which can assign a plan again.
    const lapsed = userRoles.some((ur) => !ur.active);
    return (
      <div className="rounded-[var(--fg-radius-lg)] border border-border-subtle bg-surface-card p-8 text-center">
        {/* h2: the settings layout above already carries the page's h1. */}
        <h2 className="text-heading-lg text-text-primary">
          {t(lapsed ? "lapsedTitle" : "disabledTitle")}
        </h2>
        <p className="mt-2 text-body-md text-text-secondary">
          {t(lapsed ? "lapsedBody" : "disabledBody")}
        </p>
        {lapsed ? (
          <Button
            className="mt-4"
            nativeButton={false}
            render={<Link href="/contact" />}
          >
            {t("lapsedCta")}
          </Button>
        ) : null}
      </div>
    );
  }

  if (!features.billingEnabled) {
    return (
      <LocalPaymentsContent
        roles={userRoles.map((ur) => ({
          role: ur.role,
          active: ur.active,
          subscription: ur.subscription
            ? {
                status: ur.subscription.status,
                currentPeriodEnd:
                  ur.subscription.currentPeriodEnd?.toISOString() ?? null,
              }
            : null,
        }))}
        monthlyPrices={rolePricesVnd("month")}
        yearlyPrices={rolePricesVnd("year")}
        momoEnabled={features.momoEnabled}
        zalopayEnabled={features.zalopayEnabled}
        bankTransferEnabled={features.bankTransferEnabled}
      />
    );
  }

  return (
    <BillingSettingsContent
      roles={userRoles.map((ur) => ({
        role: ur.role,
        active: ur.active,
        subscription: ur.subscription
          ? {
              status: ur.subscription.status,
              currentPeriodEnd:
                ur.subscription.currentPeriodEnd?.toISOString() ?? null,
              cancelAtPeriodEnd: ur.subscription.cancelAtPeriodEnd,
              graceEndsAt: ur.subscription.graceEndsAt?.toISOString() ?? null,
              interval: ur.subscription.interval === "year" ? "year" : "month",
            }
          : null,
      }))}
      monthlyPrices={rolePricesVnd("month")}
      yearlyPrices={rolePricesVnd("year")}
    />
  );
}
