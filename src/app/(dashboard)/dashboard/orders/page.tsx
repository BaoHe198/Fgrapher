import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { features } from "@/lib/features";
import { tabTitle } from "@/lib/page-title";

import { CustomerOrdersContent } from "./customer-orders-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.customerOrders");
  return { title: tabTitle(t("title")) };
}

export default function CustomerOrdersPage() {
  if (!features.marketplaceEnabled) {
    notFound();
  }

  return <CustomerOrdersContent />;
}
