import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound, redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { SELLER_ROLES } from "@/lib/constants";
import { features } from "@/lib/features";
import { tabTitle } from "@/lib/page-title";

import { ShopOrdersContent } from "./shop-orders-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.shopOrders");
  return { title: tabTitle(t("title")) };
}

export default async function ShopOrdersPage() {
  if (!features.marketplaceEnabled) {
    notFound();
  }
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  // Orders placed with a seller. An account that cannot list on Chợ F has
  // none and no link here; opened by address it showed an empty seller's
  // screen with nothing marked in the menu.
  if (!SELLER_ROLES.some((role) => session.user.roles.includes(role))) {
    redirect("/dashboard");
  }

  return <ShopOrdersContent />;
}
