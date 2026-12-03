import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { features } from "@/lib/features";
import { tabTitle } from "@/lib/page-title";

import { OrderDetailContent } from "./order-detail-content";

export async function generateMetadata(): Promise<Metadata> {
  // Named for what it is, not whose: a shop opens this page too.
  const t = await getTranslations("dashboardCore.orderDetail");
  return { title: tabTitle(t("pageTitle")) };
}

export default function OrderDetailPage() {
  if (!features.marketplaceEnabled) {
    notFound();
  }

  return <OrderDetailContent />;
}
