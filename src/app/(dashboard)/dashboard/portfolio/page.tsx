import type { Metadata } from "next";
import { Camera } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SubscriptionGate } from "@/components/subscription/subscription-gate";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { SectionHead } from "@/components/ui/section-head";
import { Tag } from "@/components/ui/tag";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { PROVIDER_ROLES } from "@/lib/constants";
import { listAlbums } from "@/services/albums";
import { tabTitle } from "@/lib/page-title";

import { AlbumGrid } from "./album-grid";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.portfolio");
  return { title: tabTitle(t("sectionTitle")) };
}

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string }>;
}) {
  const t = await getTranslations("dashboardCore.portfolio");
  const roleT = await getTranslations("role");

  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const canUpload = session.user.roles.some((role) =>
    PROVIDER_ROLES.includes(role),
  );
  if (!canUpload) {
    return (
      <EmptyState
        icon={<Camera />}
        titleAs="h1"
        title={t("proOnly.title")}
        description={t("proOnly.body")}
        primaryAction={
          <>
            <Button
              variant="secondary"
              size="sm"
              nativeButton={false}
              render={<Link href="/dashboard/settings/roles" />}
            >
              {t("proOnly.cta")}
            </Button>
          </>
        }
      />
    );
  }

  const profiles = await db.profile.findMany({
    where: { userId: session.user.id, role: { in: PROVIDER_ROLES } },
    orderBy: { createdAt: "asc" },
  });

  if (profiles.length === 0) {
    return (
      <EmptyState
        icon={<Camera />}
        titleAs="h1"
        title={t("noProfile.title")}
        description={t("noProfile.body")}
        primaryAction={
          <>
            <Button
              variant="secondary"
              size="sm"
              nativeButton={false}
              render={<Link href="/dashboard/my-page/info" />}
            >
              {t("noProfile.cta")}
            </Button>
          </>
        }
      />
    );
  }

  const { profile: profileParam } = await searchParams;
  const activeProfile =
    profiles.find((p) => p.role === profileParam) ?? profiles[0];

  const albums = await listAlbums(activeProfile.id);

  return (
    <div className="flex flex-col gap-5">
      <SectionHead title={t("sectionTitle")} as="h1" />

      {profiles.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          {profiles.map((p) => (
            <Tag
              key={p.id}
              selected={p.id === activeProfile.id}
              render={<Link href={`/dashboard/portfolio?profile=${p.role}`} />}
            >
              {roleT(p.role)}
            </Tag>
          ))}
        </div>
      ) : null}

      <SubscriptionGate
        role={activeProfile.role}
        fallbackTitle={t("gate.fallbackTitle", {
          role: roleT(activeProfile.role),
        })}
        fallbackText={t("gate.fallbackText")}
      >
        <AlbumGrid
          key={activeProfile.id}
          profileId={activeProfile.id}
          role={activeProfile.role}
          initialAlbums={albums.map((a) => ({
            id: a.id,
            title: a.title,
            category: a.category,
            shootDate: a.shootDate ? a.shootDate.toISOString() : null,
            coverMedia: a.coverMedia,
            mediaCount: a._count.media,
          }))}
        />
      </SubscriptionGate>
    </div>
  );
}
