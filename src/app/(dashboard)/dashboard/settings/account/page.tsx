import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { tabTitle } from "@/lib/page-title";

import { AccountSettingsForm } from "./account-settings-form";

export async function generateMetadata(): Promise<Metadata> {
  const [t, sectionT] = await Promise.all([
    getTranslations("dashboardSettings.nav"),
    getTranslations("dashboardSettings.layout"),
  ]);
  return { title: tabTitle(t("account"), sectionT("title")) };
}

export default async function AccountSettingsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const user = await db.user.findUniqueOrThrow({
    where: { id: session.user.id },
  });

  return (
    <AccountSettingsForm
      initialEmail={user.email}
      initialPendingEmail={user.pendingEmail}
      initialPhone={user.phone}
      initialPhoneVerified={user.phoneVerified}
    />
  );
}
