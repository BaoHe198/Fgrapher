import { ImageIcon, Star } from "lucide-react";
import Link from "next/link";

import { SaveProfileButton } from "@/components/profile/save-profile-button";
import { CloudinaryImage } from "@/components/ui/cloudinary-image";

export interface BrowseArtist {
  /** The account's id. */
  id: string;
  /** The profile "Lưu" saves; absent on a result cached before 03/12/2026. */
  profileId?: string;
  name: string;
  username: string;
  /** The first role only ("Nhiếp ảnh gia"). */
  role: string;
  /** Short place ("Thủ Đức, TP. Hồ Chí Minh"), or "". */
  place: string;
  /** "4,9", or null before the first review. */
  rating: string | null;
  reviews: number;
  /** "2.500.000₫", or null when the artist quotes on request. */
  priceFrom: string | null;
  cover: string | null;
  /** "Còn lịch 10/10" when the search has a shoot date. */
  availability?: string;
  /** "Nhận lịch toàn quốc" in the nationwide backfill. */
  badge?: string;
}

interface Labels {
  from: string;
  askPrice: string;
  isNew: string;
  noPhoto: string;
  /** The whole card's accessible name. */
  aria: string;
}

// Tìm kiếm F's artist card. The whole card is one link - one tab stop, the
// image's alt left empty because the name is in the link's label.
export function BrowseArtistCard({
  artist,
  labels,
  eager = false,
}: {
  artist: BrowseArtist;
  labels: Labels;
  eager?: boolean;
}) {
  const subline = [artist.role, artist.place].filter(Boolean).join(" · ");

  // Airbnb's listing card (owner, 17/11/2026): a clean square photo with at
  // most a pill or two on its corner, then the name, what and where, and
  // the price with the rating on one line. Nothing sits over the picture
  // that a photographer's work has to compete with; the one control there
  // is Airbnb's own, the save button in the far corner (03/12/2026).
  return (
    <div className="relative min-w-0">
      {/* Over the photo's corner but outside the link: a button cannot sit
          in a link, and its press must not open the profile. */}
      {artist.profileId ? (
        <SaveProfileButton
          profileId={artist.profileId}
          ownerId={artist.id}
          name={artist.name}
          variant="photo"
          className="absolute top-1.5 right-1.5 z-[1]"
        />
      ) : null}
      <Link
        href={`/profile/${artist.username}`}
        aria-label={labels.aria}
        data-shutter
        className="focus-ring group flex min-w-0 flex-col gap-2.5 rounded-[var(--fg-radius-xl)] text-text-primary"
      >
        <span className="relative block aspect-square overflow-hidden rounded-[var(--fg-radius-xl)] bg-bg-sunken">
          {artist.cover ? (
            <CloudinaryImage
              src={artist.cover}
              alt=""
              fill
              // Not next/image's own `priority`: since Next 16 that only adds
              // a preload link with no fetch priority, and on the live site the
              // first card's photo (the largest thing on Tìm kiếm F) queued
              // behind the page's scripts for 1.7 s on a slow connection.
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              // What the grid really gives a card: one column below 430px,
              // two up to md, then columns of 240 to about 340px. The browser
              // picks the photo's width from this, so it has to be true: the
              // old "50vw" for every phone sent a narrow phone a copy too
              // small for its single full-width column.
              sizes="(max-width: 429px) 100vw, (max-width: 767px) 50vw, 340px"
              className="object-cover transition-transform duration-[var(--fg-dur-400)] ease-fg-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <span className="absolute inset-0 grid place-content-center justify-items-center gap-1.5 p-2 text-center text-meta text-text-secondary">
              <ImageIcon aria-hidden className="size-6" />
              {labels.noPhoto}
            </span>
          )}
          <span className="absolute top-3 left-3 flex flex-col items-start gap-1.5">
            {artist.availability ? (
              <span className="rounded-full bg-bg-surface/95 px-2.5 py-1 text-meta font-semibold text-success shadow-[var(--shadow-sm)]">
                {artist.availability}
              </span>
            ) : null}
            {artist.badge ? (
              <span className="rounded-full bg-bg-surface/95 px-2.5 py-1 text-meta font-semibold text-text-primary shadow-[var(--shadow-sm)]">
                {artist.badge}
              </span>
            ) : null}
            {!artist.rating && !artist.availability && !artist.badge ? (
              <span className="rounded-full bg-bg-surface/95 px-2.5 py-1 text-meta font-semibold text-text-primary shadow-[var(--shadow-sm)]">
                {labels.isNew}
              </span>
            ) : null}
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-0.5 px-0.5">
          <strong className="truncate text-body-md font-semibold">
            {artist.name}
          </strong>
          {subline ? (
            <span className="truncate text-body-sm text-text-secondary">
              {subline}
            </span>
          ) : null}
          <span className="flex items-center gap-1 text-body-sm text-text-secondary">
            {artist.priceFrom ? (
              <span>
                {labels.from}{" "}
                <strong className="font-semibold text-text-primary tabular-nums">
                  {artist.priceFrom}
                </strong>
              </span>
            ) : (
              <span>{labels.askPrice}</span>
            )}
            {artist.rating ? (
              <>
                <span aria-hidden>·</span>
                <Star aria-hidden className="size-3 fill-current" />
                <span>
                  {artist.rating} ({artist.reviews})
                </span>
              </>
            ) : null}
          </span>
        </span>
      </Link>
    </div>
  );
}
