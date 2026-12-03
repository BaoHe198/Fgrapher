import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { adminSessionForPage } from "@/lib/admin";
import { asApiJson } from "@/lib/auth-helpers";
import { listReports } from "@/services/admin";
import { tabTitle } from "@/lib/page-title";

import { AdminReportsClient, type ReportRow } from "./reports-client";

// The tab the screen opens on ("pending") is read here, with the page
// (27/11/2026), instead of by GET /api/admin/reports?status=PENDING after it
// has loaded. Same gate (requireAdmin) and same reader (listReports) as that
// route; the other tabs still load when chosen.
export async function generateMetadata(): Promise<Metadata> {
  const [t, sectionT] = await Promise.all([
    getTranslations("accountFlows.admin.sidebar"),
    getTranslations("sharedComponents.dashboardNav.items"),
  ]);
  return { title: tabTitle(t("reports"), sectionT("admin")) };
}

export default async function AdminReportsPage() {
  if (!(await adminSessionForPage())) return null;

  const { reports } = await listReports({ status: "PENDING" });

  return (
    <AdminReportsClient initialReports={asApiJson<ReportRow[]>(reports)} />
  );
}
