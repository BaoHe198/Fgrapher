import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { features } from "@/lib/features";

import { CartContent } from "./cart-content";

// Its own name in the browser tab: these three pages all carried the home
// page's title, so two tabs of the shop could not be told apart.
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("publicPages.cart");
  return { title: `${t("heading")} — Fgrapher` };
}

export default function CartPage() {
  if (!features.marketplaceEnabled) {
    notFound();
  }

  return <CartContent />;
}
