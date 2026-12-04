import type { Metadata } from "next";
import { ListPlus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { artistCardView } from "@/components/browse/artist-card-view";
import { BrowseArtistCard } from "@/components/browse/browse-artist-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { toArtistCardData } from "@/lib/artist-card-data";
import { tabTitle } from "@/lib/page-title";
import { getSharedList } from "@/services/saved-lists";

// A saved list as someone holding its link sees it (owner, 03/12/2026,
// after Airbnb's shared wishlists): the list's name and the artists in it
// who are public right now. Nothing says who made it. The address is the
// only key, so the page asks search engines to stay out, and a link that
// was turned off (or never existed) is an ordinary "not found".

interface PageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const [{ token }, t] = await Promise.all([
    params,
    getTranslations("publicPages.sharedList"),
  ]);
  const list = await getSharedList(token);
  return {
    title: list ? tabTitle(t("metaTitle", { name: list.name })) : undefined,
    robots: { index: false, follow: false },
  };
}

export default async function SharedListPage({ params }: PageProps) {
  const { token } = await params;
  const [list, t, view] = await Promise.all([
    getSharedList(token),
    getTranslations("publicPages.sharedList"),
    artistCardView(),
  ]);
  if (!list) notFound();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-8 xl:px-12 py-10 max-md:px-5 max-md:py-8">
      <header className="flex flex-col gap-2">
        <p className="text-meta font-semibold! tracking-wide text-text-secondary uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="text-display-md text-text-primary">{list.name}</h1>
        <p className="max-w-2xl text-body-md text-text-secondary">
          {t("count", { count: list.items.length })} · {t("intro")}
        </p>
      </header>

      {list.items.length === 0 ? (
        <EmptyState
          icon={<ListPlus />}
          title={t("empty.title")}
          description={t("empty.body")}
          primaryAction={
            <Link
              href="/browse"
              className={buttonVariants({ variant: "accent" })}
            >
              {t("empty.cta")}
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-x-4 gap-y-5 min-[430px]:grid-cols-2 min-[430px]:gap-y-8 md:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] md:gap-x-5">
          {list.items.map((item, index) => {
            const { artist, labels } = view(toArtistCardData(item.card));
            return (
              <BrowseArtistCard
                key={item.profileId}
                // The bookmark saves the profile the list's maker saved.
                artist={{ ...artist, profileId: item.profileId }}
                labels={labels}
                eager={index < 2}
              />
            );
          })}
        </div>
      )}

      {list.items.length > 0 ? (
        <aside className="flex flex-col items-start gap-3 rounded-[var(--fg-radius-xl)] bg-bg-sunken p-6">
          <div className="flex flex-col gap-1">
            <h2 className="text-heading-sm text-text-primary">
              {t("ctaTitle")}
            </h2>
            <p className="text-body-sm text-text-secondary">{t("ctaBody")}</p>
          </div>
          <Link
            href="/browse"
            className={buttonVariants({ variant: "accent" })}
          >
            {t("ctaButton")}
          </Link>
        </aside>
      ) : null}
    </div>
  );
}
