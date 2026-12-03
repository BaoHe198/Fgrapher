import { getTranslations } from "next-intl/server";

import { type ArtistCardData, cardRating } from "@/lib/artist-card-data";
import { shortPlace } from "@/lib/location";
import { formatCurrency } from "@/lib/utils";

import type { BrowseArtist } from "./browse-artist-card";

/**
 * An artist as Tìm kiếm F's card shows them, worded in the visitor's
 * language, for the pages that show the same card outside the search: the
 * saved page and a shared list. One function, so those cards and the
 * search's read alike.
 */
export async function artistCardView() {
  const [t, roleT] = await Promise.all([
    getTranslations("publicPages.browse"),
    getTranslations("role"),
  ]);

  return (data: ArtistCardData) => {
    const artist: BrowseArtist = {
      id: data.userId,
      profileId: data.profileId,
      name: data.name ?? t("unnamed"),
      username: data.username,
      role: data.role ? roleT(data.role) : "",
      place: data.location ? shortPlace(data.location) : "",
      rating: cardRating(data),
      reviews: data.reviews,
      priceFrom: data.priceMin ? formatCurrency(data.priceMin) : null,
      cover: data.photos[0] ?? null,
      photos: data.photos,
    };
    const labels = {
      from: t("v3.from"),
      askPrice: t("v3.askPrice"),
      isNew: t("v3.isNew"),
      noPhoto: t("v3.noPhoto"),
      aria: [
        artist.name,
        artist.role,
        artist.place,
        artist.priceFrom
          ? t("v3.ariaPrice", { price: artist.priceFrom })
          : t("v3.askPrice"),
        artist.rating
          ? t("v3.ariaRating", { rating: artist.rating, count: artist.reviews })
          : t("v3.isNew"),
      ]
        .filter(Boolean)
        .join(", "),
    };
    return { artist, labels };
  };
}
