"use client";

import { ArrowRight, MapPin, X } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import {
  PlacePhotoCredits,
  PlacePhotoMosaic,
  PlacePhotoStrip,
  usePlacePhotos,
} from "@/components/fmap/fmap-place-photos";
import { monthsLabel } from "@/components/places/months-label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PlaceCard } from "@/services/places";

/**
 * A photo spot chosen on Fmap: its photos, facts at a glance, its page.
 *
 * The photos are the spot's own and those from albums providers shot there
 * (see placePreviewPhotos); each provider is named, and the name leads to
 * the album, which is how a visitor gets from a place to someone to book.
 */
export function FmapPlacePreview({
  place,
  onClose,
  inline = false,
}: {
  place: PlaceCard;
  onClose: () => void;
  /** Inside the phone sheet rather than floating over the map. */
  inline?: boolean;
}) {
  const t = useTranslations("places");
  const fmapT = useTranslations("places.fmap");
  const months = monthsLabel(place.bestMonths, t);
  const photos = usePlacePhotos(place.id);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <section
      aria-label={place.name}
      className={cn(
        "flex flex-col gap-3 p-4",
        inline
          ? "relative"
          : "absolute top-3 right-3 z-20 w-[340px] rounded-[var(--fg-radius-xl)] border border-border-subtle bg-surface-card shadow-[var(--shadow-lg)]",
      )}
    >
      {/* It sits on a photo now, so it carries its own surface: a bare
          cross was lost against a bright picture. */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={fmapT("close")}
        className="absolute top-2 right-2 z-10 size-11 rounded-full bg-bg-surface/90 shadow-[var(--shadow-sm)] backdrop-blur hover:bg-bg-surface"
        onClick={onClose}
      >
        <X />
      </Button>
      <div className="flex flex-col gap-3">
        {/* A phone has no hover card, so this is where the photos are seen:
            a strip to swipe through, each large enough to judge. On a wide
            screen the same photos sit together as one block. */}
        {inline ? (
          <PlacePhotoStrip
            photos={photos}
            fallbackUrl={place.coverUrl}
            placeName={place.name}
          />
        ) : (
          <PlacePhotoMosaic
            photos={photos}
            fallbackUrl={place.coverUrl}
            placeName={place.name}
            tiles={5}
            className="rounded-[var(--fg-radius-md)]"
          />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-heading-sm [overflow-wrap:anywhere] text-text-primary">
            {place.name}
          </p>
          <p className="flex items-center gap-1 text-body-sm text-text-secondary">
            <MapPin aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">
              {t(`kinds.${place.kind}`)} · {place.provinceName}
            </span>
          </p>
          <p className="text-meta text-text-tertiary">
            {[months, t("card.albums", { count: place.albumCount })]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <PlacePhotoCredits photos={photos} linked />
          {place.operatingStatus !== "OPEN" ? (
            <Badge variant="warning">
              {t(`status.${place.operatingStatus}`)}
            </Badge>
          ) : null}
        </div>
      </div>
      <Button
        variant="primary"
        nativeButton={false}
        render={<Link href={place.href} />}
      >
        {fmapT("open")}
        <ArrowRight aria-hidden />
      </Button>
    </section>
  );
}
