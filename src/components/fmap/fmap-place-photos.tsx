"use client";

import { ImageIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CloudinaryImage } from "@/components/ui/cloudinary-image";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { PlacePreviewPhoto } from "@/lib/places/preview-photos";

// A spot's photos on Bản đồ F (project owner, 02/12/2026): pointing at a
// spot shows what it looks like, from the spot's own photos and from the
// albums providers shot there. Asked for once per spot and kept: the hover
// card and the full card show the same set, and a pointer passing back and
// forth over a dot does not ask again.

const cache = new Map<string, Promise<PlacePreviewPhoto[]>>();

function load(placeId: string) {
  let pending = cache.get(placeId);
  if (!pending) {
    pending = fetch(`/api/places/${encodeURIComponent(placeId)}/photos`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then(
        (body: { data: { photos: PlacePreviewPhoto[] } }) => body.data.photos,
      );
    // A failure is not remembered: the next look at the spot tries again.
    pending.catch(() => cache.delete(placeId));
    cache.set(placeId, pending);
  }
  return pending;
}

/** `photos` is null until they arrive; an empty list means the spot has none. */
export function usePlacePhotos(placeId: string) {
  const [state, setState] = useState<{
    placeId: string;
    photos: PlacePreviewPhoto[] | null;
  }>({ placeId, photos: null });

  useEffect(() => {
    let live = true;
    load(placeId).then(
      (photos) => {
        if (live) setState({ placeId, photos });
      },
      () => {
        if (live) setState({ placeId, photos: [] });
      },
    );
    return () => {
      live = false;
    };
  }, [placeId]);

  // A card reused for another spot must not show the previous spot's photos
  // while the new ones are on their way.
  return state.placeId === placeId ? state.photos : null;
}

/** The providers credited in a set of photos, each once, in order. */
export function photoCredits(photos: PlacePreviewPhoto[]) {
  const seen = new Set<string>();
  const credits: { name: string; href: string | null }[] = [];
  for (const photo of photos) {
    if (!photo.credit || seen.has(photo.credit)) continue;
    seen.add(photo.credit);
    credits.push({ name: photo.credit, href: photo.href });
  }
  return credits;
}

/**
 * Up to three or five photos as one block: the first large, the rest small
 * beside it. With more photos than tiles, the last tile says how many more.
 *
 * Until the photos arrive it shows the spot's cover, which the map already
 * has, so the card is never an empty box.
 */
export function PlacePhotoMosaic({
  photos,
  fallbackUrl,
  placeName,
  tiles,
  className,
}: {
  photos: PlacePreviewPhoto[] | null;
  fallbackUrl: string | null;
  placeName: string;
  tiles: 3 | 5;
  className?: string;
}) {
  const t = useTranslations("places.fmap");

  if (photos === null && !fallbackUrl) {
    return <Skeleton className={cn("aspect-[3/2] w-full", className)} />;
  }
  const list: PlacePreviewPhoto[] =
    photos && photos.length > 0
      ? photos
      : fallbackUrl
        ? [{ url: fallbackUrl, credit: null, href: null }]
        : [];

  if (list.length === 0) {
    return (
      <div
        className={cn(
          "flex aspect-[3/2] w-full flex-col items-center justify-center gap-1.5 bg-bg-sunken text-meta text-text-secondary",
          className,
        )}
      >
        <ImageIcon aria-hidden className="size-6" />
        {t("noPhotos")}
      </div>
    );
  }

  const shown =
    list.length >= 5 && tiles === 5 ? 5 : list.length >= 3 ? 3 : list.length;
  const more = list.length - shown;
  const layout =
    shown === 5
      ? "grid aspect-[2/1] grid-cols-4 grid-rows-2"
      : shown === 3
        ? "grid aspect-[3/2] grid-cols-3 grid-rows-2"
        : shown === 2
          ? "grid aspect-[2/1] grid-cols-2"
          : "grid aspect-[3/2] grid-cols-1";

  return (
    <div className={cn("w-full gap-0.5 overflow-hidden", layout, className)}>
      {list.slice(0, shown).map((photo, index) => (
        <span
          key={photo.url}
          className={cn(
            "relative block overflow-hidden bg-bg-sunken",
            index === 0 && shown >= 3 && "col-span-2 row-span-2",
          )}
        >
          <CloudinaryImage
            src={photo.url}
            alt={
              photo.credit
                ? t("photoAltBy", { credit: photo.credit, name: placeName })
                : t("photoAlt", { name: placeName })
            }
            fill
            maxWidth={800}
            sizes={index === 0 ? "340px" : "115px"}
            className="object-cover"
          />
          {more > 0 && index === shown - 1 ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-body-sm font-semibold text-white">
              {t("morePhotos", { count: more })}
            </span>
          ) : null}
        </span>
      ))}
    </div>
  );
}

/**
 * The same photos as a strip to swipe through, for the phone's sheet: each
 * tile is large enough to judge a place by, and the next one peeks in from
 * the edge to say there is more.
 */
export function PlacePhotoStrip({
  photos,
  fallbackUrl,
  placeName,
}: {
  photos: PlacePreviewPhoto[] | null;
  fallbackUrl: string | null;
  placeName: string;
}) {
  const t = useTranslations("places.fmap");

  if (photos === null && !fallbackUrl) {
    return <Skeleton className="h-28 w-full rounded-[var(--fg-radius-md)]" />;
  }
  const list: PlacePreviewPhoto[] =
    photos && photos.length > 0
      ? photos
      : fallbackUrl
        ? [{ url: fallbackUrl, credit: null, href: null }]
        : [];

  if (list.length === 0) {
    return (
      <div className="flex h-28 w-full items-center justify-center gap-2 rounded-[var(--fg-radius-md)] bg-bg-sunken text-meta text-text-secondary">
        <ImageIcon aria-hidden className="size-5" />
        {t("noPhotos")}
      </div>
    );
  }

  return (
    <ul className="-mx-4 flex snap-x gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {list.map((photo) => (
        <li
          key={photo.url}
          className="relative aspect-[4/3] h-28 shrink-0 snap-start overflow-hidden rounded-[var(--fg-radius-md)] bg-bg-sunken"
        >
          <CloudinaryImage
            src={photo.url}
            alt={
              photo.credit
                ? t("photoAltBy", { credit: photo.credit, name: placeName })
                : t("photoAlt", { name: placeName })
            }
            fill
            maxWidth={800}
            sizes="150px"
            className="object-cover"
          />
        </li>
      ))}
    </ul>
  );
}

/** "Ảnh: Nam Đặng Photography, Huy Lý Films", each a link to the album. */
export function PlacePhotoCredits({
  photos,
  linked,
  className,
}: {
  photos: PlacePreviewPhoto[] | null;
  /** In the hover card nothing can be clicked, so the names are plain text. */
  linked: boolean;
  className?: string;
}) {
  const t = useTranslations("places.fmap");
  const credits = photos ? photoCredits(photos) : [];
  if (credits.length === 0) return null;
  const named = credits.slice(0, 2);
  const others = credits.length - named.length;

  const names = named.map((credit, index) => (
    <span key={credit.name}>
      {index > 0 ? ", " : null}
      {linked && credit.href ? (
        <Link
          href={credit.href}
          className="font-semibold! text-text-link underline-offset-2 hover:underline"
        >
          {credit.name}
        </Link>
      ) : (
        credit.name
      )}
    </span>
  ));

  return (
    <p className={cn("text-meta text-text-tertiary", className)}>
      {t.rich(others > 0 ? "photosByMore" : "photosBy", {
        names: () => names,
        count: others,
      })}
    </p>
  );
}
