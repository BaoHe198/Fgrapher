import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { tabTitle } from "@/lib/page-title";

// Only here to name the browser tab: the page beside it is a Client
// Component, which cannot export metadata.
export async function generateMetadata(): Promise<Metadata> {
  const [t, sectionT] = await Promise.all([
    getTranslations("accountFlows.admin.sidebar"),
    getTranslations("sharedComponents.dashboardNav.items"),
  ]);
  return { title: tabTitle(t("roleChangeRequests"), sectionT("admin")) };
}

export default function TitleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
