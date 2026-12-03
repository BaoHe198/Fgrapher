import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { features } from "@/lib/features";
import { listNotifications } from "@/services/notification";
import { tabTitle } from "@/lib/page-title";

import { NotificationsClient } from "./notifications-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.notifications");
  return { title: tabTitle(t("title")) };
}

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  // Only the default "ALL" tab's first page is worth fetching server-side
  // — every other tab (including client-side type filtering) is a fast
  // follow-up fetch from here, same as before.
  const { notifications } = await listNotifications({
    userId: session.user.id,
    unreadOnly: false,
    page: 1,
  });

  return (
    <NotificationsClient
      initialNotifications={notifications}
      marketplaceEnabled={features.marketplaceEnabled}
      socialFeedEnabled={features.socialFeedEnabled}
    />
  );
}
