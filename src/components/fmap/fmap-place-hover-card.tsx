"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  PlacePhotoCredits,
  PlacePhotoMosaic,
  usePlacePhotos,
} from "@/components/fmap/fmap-place-photos";
import type { PlaceCard } from "@/services/places";

/**
 * What appears beside a photo spot while the pointer is on its dot: photos
 * of the place, its name, and whose photos they are. A look, not a control:
 * the pointer passes through it, and a click on the dot opens the full card.
 */
export function FmapPlaceHoverCard({ place }: { place: PlaceCard }) {
  const t = useTranslations("places");
  const fmapT = useTranslations("places.fmap");
  const photos = usePlacePhotos(place.id);

  return (
    <div className="flex w-64 flex-col text-left">
      <PlacePhotoMosaic
        photos={photos}
        fallbackUrl={place.coverUrl}
        placeName={place.name}
        tiles={3}
      />
      <div className="flex flex-col gap-1 p-3">
        <p className="text-body-md font-semibold! [overflow-wrap:anywhere] text-text-primary">
          {place.name}
        </p>
        <p className="flex items-center gap-1 text-meta text-text-secondary">
          <MapPin aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">
            {t(`kinds.${place.kind}`)} ·{" "}
            {place.wardName
              ? `${place.wardName}, ${place.provinceName}`
              : place.provinceName}
          </span>
        </p>
        <PlacePhotoCredits photos={photos} linked={false} />
        <p className="text-meta text-text-tertiary">{fmapT("hoverHint")}</p>
      </div>
    </div>
  );
}
