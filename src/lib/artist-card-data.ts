import type { Role } from "@prisma/client";

/**
 * What a card needs to know about an artist, as plain values: no dates, no
 * nested rows, nothing private. It is what the server hands the browser for
 * "recently viewed" (the browser words it in the visitor's language), and
 * what the saved and shared-list pages build their cards from.
 */
export interface ArtistCardData {
  /** The account. */
  userId: string;
  /** The profile a "Lưu" on this card saves. */
  profileId: string;
  username: string;
  /** The shop or stage name, else the person's; null when neither is set. */
  name: string | null;
  /** The first role only, so the line under the name never wraps. */
  role: Role | null;
  /** "Phường Sài Gòn, Thành phố Hồ Chí Minh", or "". */
  location: string;
  priceMin: number | null;
  /** 0 before the first review. */
  rating: number;
  reviews: number;
  /** Approved photos only, the cover first, five at most. */
  photos: string[];
}

/** The parts of a search result (services/search.ts ProviderCard) read here. */
interface CardSource {
  userId: string;
  profileId: string;
  user: { username: string | null; name: string | null };
  displayName: string | null;
  roles: Role[];
  location: string | null;
  priceMin: number | null;
  avgRating: number;
  reviewCount: number;
  media: { url: string; type: string }[];
}

export function toArtistCardData(card: CardSource): ArtistCardData {
  return {
    userId: card.userId,
    profileId: card.profileId,
    username: card.user.username ?? "",
    name: card.displayName ?? card.user.name ?? null,
    role: card.roles[0] ?? null,
    location: card.location ?? "",
    priceMin: card.priceMin,
    rating: card.reviewCount > 0 ? card.avgRating : 0,
    reviews: card.reviewCount,
    photos: card.media
      .filter((media) => media.type === "IMAGE")
      .map((media) => media.url),
  };
}

/** "4,9", the way every card writes a rating; null before the first review. */
export function cardRating(data: Pick<ArtistCardData, "rating" | "reviews">) {
  return data.reviews > 0 ? data.rating.toFixed(1).replace(".", ",") : null;
}
