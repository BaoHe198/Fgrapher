import type { Metadata } from "next";
import { Bookmark, Link2, ListPlus } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { artistCardView } from "@/components/browse/artist-card-view";
import { BrowseArtistCard } from "@/components/browse/browse-artist-card";
import { RecentlyViewedRow } from "@/components/home/recently-viewed-row";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHead } from "@/components/ui/section-head";
import { Tag } from "@/components/ui/tag";
import { toArtistCardData } from "@/lib/artist-card-data";
import { auth } from "@/lib/auth";
import { tabTitle } from "@/lib/page-title";
import { getSavedOverview } from "@/services/saved-lists";

import { ListButton } from "./list-button";
import { ListToolbar } from "./list-toolbar";
import { NewListButton } from "./new-list-button";
import { UnsaveButton } from "./unsave-button";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboardCore.saved");
  return { title: tabTitle(t("title")) };
}

/**
 * What this page's grid gives a card: two across on a phone, three from
 * 640px, four from 1280px, beside the dashboard's 232px menu from 1024px.
 * The browser picks each photo's width from this.
 */
const SAVED_GRID_SIZES =
  "(min-width: 1280px) 270px, (min-width: 1024px) 24vw, (min-width: 640px) 31vw, 46vw";

// "Đã lưu": every artist the viewer saved, and the same artists under the
// lists the viewer made for them (owner, 03/12/2026, after Airbnb's
// wishlists). "Tất cả" is everyone; a list is opened by ?list=<id>, and
// from there it can be shared by link, renamed or deleted.
export default async function SavedProfilesPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string }>;
}) {
  const session = await auth();
  if (!session?.user) {
    redirect("/login");
  }

  const [{ list: listParam }, overview, t, view] = await Promise.all([
    searchParams,
    getSavedOverview(session.user.id),
    getTranslations("dashboardCore.saved"),
    artistCardView(),
  ]);

  // An id that is not one of the viewer's lists is simply "Tất cả".
  const open = overview.lists.find((list) => list.id === listParam) ?? null;
  const items = open
    ? overview.items.filter((item) => item.listId === open.id)
    : overview.items;
  const listName = new Map(overview.lists.map((list) => [list.id, list.name]));
  const countIn = (listId: string) =>
    overview.items.filter((item) => item.listId === listId).length;

  const nothingAtAll =
    overview.items.length === 0 && overview.lists.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <SectionHead title={t("title")} as="h1" className="mb-0" />

      {nothingAtAll ? null : (
        <nav aria-label={t("lists")} className="flex flex-wrap gap-2">
          <Tag
            selected={!open}
            aria-current={!open ? "page" : undefined}
            render={<Link href="/saved" />}
            className="inline-flex items-center"
          >
            {t("all")}
            <span className="ml-1.5 font-normal! tabular-nums opacity-80">
              {overview.items.length}
            </span>
          </Tag>
          {overview.lists.map((list) => (
            <Tag
              key={list.id}
              selected={open?.id === list.id}
              aria-current={open?.id === list.id ? "page" : undefined}
              render={<Link href={`/saved?list=${list.id}`} />}
              className="inline-flex max-w-full items-center"
            >
              {list.shareToken ? (
                <>
                  <Link2 aria-hidden className="mr-1.5 size-3.5 shrink-0" />
                  <span className="sr-only">{t("sharedBadge")}: </span>
                </>
              ) : null}
              <span className="truncate">{list.name}</span>
              <span className="ml-1.5 font-normal! tabular-nums opacity-80">
                {countIn(list.id)}
              </span>
            </Tag>
          ))}
          <NewListButton />
        </nav>
      )}

      {open ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-body-sm text-text-secondary">
            {t("count", { count: items.length })}
            {open.shareToken ? ` · ${t("sharedBadge")}` : ""}
          </p>
          {/* Keyed: each list has its own dialogs and its own link. */}
          <ListToolbar key={open.id} list={open} />
        </div>
      ) : null}

      {items.length === 0 ? (
        open ? (
          <EmptyState
            icon={<ListPlus />}
            title={t("emptyList.title")}
            description={t("emptyList.body")}
            primaryAction={
              <Link
                href={overview.items.length > 0 ? "/saved" : "/browse"}
                className={buttonVariants({ variant: "accent" })}
              >
                {overview.items.length > 0
                  ? t("emptyList.cta")
                  : t("empty.cta")}
              </Link>
            }
          />
        ) : (
          <EmptyState
            icon={<Bookmark />}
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
        )
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
          {items.map((item, index) => {
            const { artist, labels } = view(toArtistCardData(item.card));
            return (
              <div key={item.profileId} className="flex min-w-0 flex-col gap-1">
                <BrowseArtistCard
                  // No bookmark over the photo here: everyone on this page
                  // is saved, and "Bỏ lưu" under the card says so in words.
                  artist={{ ...artist, profileId: undefined }}
                  labels={labels}
                  sizes={SAVED_GRID_SIZES}
                  eager={index < 2}
                />
                {/* One line where a card is wide enough, the list's name
                    giving way first; one under the other on a phone, where
                    two cards share the screen. */}
                <div className="flex items-center justify-between gap-1 max-sm:flex-col max-sm:items-start max-sm:gap-0">
                  <ListButton
                    profileId={item.profileId}
                    name={artist.name}
                    listName={
                      item.listId ? (listName.get(item.listId) ?? null) : null
                    }
                  />
                  <UnsaveButton profileId={item.profileId} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RecentlyViewedRow contained />
    </div>
  );
}
