import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { PROVIDER_ROLES } from "@/lib/constants";
import {
  getProviderReviewStats,
  listProviderReviews,
} from "@/services/reviews";
import { tabTitle } from "@/lib/page-title";

import { ReviewsDashboardContent } from "./reviews-dashboard-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.reviews");
  return { title: tabTitle(t("title")) };
}

export default async function DashboardReviewsPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }
  // A provider's page. An account without such a role has no link to it;
  // opened by address it showed an empty copy of someone else's screen
  // with nothing marked in the menu. Same answer as Lịch làm việc.
  if (!session.user.roles.some((role) => PROVIDER_ROLES.includes(role))) {
    redirect("/dashboard");
  }

  const [stats, reviews] = await Promise.all([
    getProviderReviewStats(session.user.id),
    listProviderReviews({ providerId: session.user.id }),
  ]);

  return (
    <ReviewsDashboardContent
      stats={stats}
      reviews={reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        content: r.content,
        response: r.response,
        createdAt: r.createdAt.toISOString(),
        reviewer: r.reviewer,
        serviceName: r.booking.service?.name ?? null,
      }))}
    />
  );
}
