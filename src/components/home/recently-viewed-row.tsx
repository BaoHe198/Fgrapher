"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

import { ArtistRow, type RowArtist } from "@/components/home/artist-row";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { apiGet } from "@/lib/api-get";
import { type ArtistCardData, cardRating } from "@/lib/artist-card-data";
import { shortPlace } from "@/lib/location";
import {
  clearRecentlyViewed,
  recentlyViewedServerSnapshot,
  recentlyViewedSnapshot,
  subscribeRecentlyViewed,
} from "@/lib/recently-viewed";
import { cn, formatCurrency } from "@/lib/utils";

interface RecentlyViewedRowProps {
  /**
   * Inside a page that already has its own margins (the saved page), where
   * the home page's row would bleed to the screen's edge.
   */
  contained?: boolean;
  /** Leave this artist out: the profile the row sits on. */
  except?: string;
}

/**
 * "Đã xem gần đây": the artists this visitor opened lately, as one more row
 * (owner, 03/12/2026, after Airbnb's). The list is this browser's own; the
 * cards are asked for fresh, so nobody unpublished since is shown.
 *
 * Nothing is in the page's HTML: a visitor with no history gets no row, and
 * one with a history gets a placeholder of the row's height as soon as the
 * page wakes, so what is under it moves once, early. A row that could not
 * be fetched simply is not there: it is an extra, not something asked for.
 */
export function RecentlyViewedRow({
  contained = false,
  except,
}: RecentlyViewedRowProps) {
  const t = useTranslations("sharedComponents.recentlyViewed");
  const roleT = useTranslations("role");
  const stored = useSyncExternalStore(
    subscribeRecentlyViewed,
    recentlyViewedSnapshot,
    recentlyViewedServerSnapshot,
  );
  const asked = stored.filter((username) => username !== except).join(",");
  const [answer, setAnswer] = useState<{
    asked: string;
    cards: ArtistCardData[] | null;
  } | null>(null);

  useEffect(() => {
    if (!asked) return;
    let stale = false;
    void apiGet<ArtistCardData[]>(
      `/api/search/cards?u=${encodeURIComponent(asked)}`,
    ).then((body) => {
      if (!stale) setAnswer({ asked, cards: body?.data ?? null });
    });
    return () => {
      stale = true;
    };
  }, [asked]);

  if (!asked) return null;

  if (answer?.asked !== asked) {
    return (
      <div
        aria-hidden
        className={cn(
          "flex flex-col gap-3 pt-10 max-md:pt-8",
          !contained && "mx-auto max-w-[1440px] px-8 xl:px-12 max-md:px-5",
        )}
      >
        <Skeleton className="h-7 w-44" />
        <div className="flex gap-3 overflow-hidden">
          {[0, 1, 2, 3, 4, 5].map((at) => (
            <div
              key={at}
              className="flex w-[calc((100%-3.75rem)/6)] shrink-0 flex-col gap-2 max-xl:w-[calc((100%-3rem)/5)] max-lg:w-[calc((100%-2.25rem)/4)] max-md:w-[calc((100%-1.5rem)/3)] max-sm:w-[44%]"
            >
              <Skeleton className="aspect-square w-full rounded-[var(--fg-radius-xl)]" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const artists: RowArtist[] = (answer.cards ?? []).map((card) => {
    const role = card.role ? roleT(card.role) : "";
    const place = card.location ? shortPlace(card.location) : "";
    return {
      id: card.userId,
      profileId: card.profileId,
      username: card.username,
      name: card.name ?? t("unnamed"),
      subtitle: role && place ? t("roleIn", { role, place }) : role || place,
      cover: card.photos[0] ?? null,
      priceFrom: card.priceMin ? formatCurrency(card.priceMin) : null,
      rating: cardRating(card),
      reviews: card.reviews,
      favourite: false,
    };
  });

  return (
    <ArtistRow
      title={t("title")}
      artists={artists}
      contained={contained}
      action={
        <button
          type="button"
          aria-label={t("clearAria")}
          onClick={() => {
            clearRecentlyViewed();
            toast.add({ title: t("cleared") });
          }}
          className="focus-ring rounded-[var(--fg-radius-sm)] px-1 text-body-sm font-semibold! text-text-secondary underline underline-offset-4 hover:text-text-primary"
        >
          {t("clear")}
        </button>
      }
    />
  );
}
