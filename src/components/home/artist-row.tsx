"use client";

import { ArrowRight, ChevronLeft, ChevronRight, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { ProfileCardLink } from "@/components/cards/profile-card-link";
import { SaveProfileButton } from "@/components/profile/save-profile-button";
import { FgImage } from "@/components/ui/fg-image";
import { cn } from "@/lib/utils";

export interface RowArtist {
  /** The account's id. */
  id: string;
  /** The profile "Lưu" saves; absent on a result cached before 03/12/2026. */
  profileId?: string;
  username: string;
  name: string;
  /** "Nhiếp ảnh gia ở Thủ Đức, TP. Hồ Chí Minh". */
  subtitle: string;
  cover: string | null;
  /** "1.500.000₫", or null when the artist quotes on request. */
  priceFrom: string | null;
  /** "4,9", or null before the first review. */
  rating: string | null;
  reviews: number;
  /** "Được yêu thích": only from real reviews (see the page). */
  favourite: boolean;
}

// One horizontal row of the Airbnb-style home page (owner, 17/11/2026): a
// title that links to the full search, two round arrows that page the row,
// and square photo cards - name, what and where, then the price and rating
// on one line. The row scrolls by touch or trackpad as well; the arrows
// only appear where there is somewhere to go.
//
// Sized against Airbnb's own rows (measured 03/12/2026): a 20px heading,
// small filled arrows, many small cards with 20px corners and a 12px gap -
// six across at 1280px and up where there were five, and a little over two
// on a phone where there was one and a half - with the name at 14px and
// the two lines under it at 12px.
//
// "Đã xem gần đây" is the same row with no search behind its title (no
// href), a "Xóa" beside the arrows (action), and, on the saved page, kept
// inside that page's own margins (contained) where the home page's row runs
// to the screen's edge.
export function ArtistRow({
  title,
  href,
  artists,
  action,
  contained = false,
}: {
  title: string;
  href?: string;
  artists: RowArtist[];
  action?: React.ReactNode;
  contained?: boolean;
}) {
  const t = useTranslations("home.rows");
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const update = () =>
      setEdges({
        start: el.scrollLeft <= 4,
        end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
      });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const page = (dir: -1 | 1) => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: dir * el.clientWidth * 0.9,
      behavior: reduce ? "auto" : "smooth",
    });
  };

  if (artists.length === 0) return null;

  const arrow =
    "focus-ring flex size-8 items-center justify-center rounded-full bg-bg-sunken text-text-primary transition-[opacity,transform] duration-[var(--fg-dur-150)] hover:scale-105 hover:shadow-[var(--shadow-sm)] disabled:cursor-default disabled:opacity-30 disabled:hover:scale-100";

  return (
    <section
      className={cn(
        "pt-10 max-md:pt-8",
        !contained && "mx-auto max-w-[1440px] px-8 xl:px-12 max-md:px-5",
      )}
    >
      <div className="mb-3 flex items-center gap-4">
        <h2 className="text-heading-md text-text-primary max-md:text-heading-sm">
          {href ? (
            <Link
              href={href}
              className="group/title focus-ring inline-flex items-center gap-1.5"
            >
              {title}
              <ArrowRight
                aria-hidden
                className="size-4 shrink-0 transition-transform duration-[var(--fg-dur-260)] ease-fg-out group-hover/title:translate-x-1"
              />
            </Link>
          ) : (
            title
          )}
        </h2>
        {action}
        <div className="ml-auto flex gap-2 max-md:hidden">
          <button
            type="button"
            aria-label={t("previous")}
            disabled={edges.start}
            onClick={() => page(-1)}
            className={arrow}
          >
            <ChevronLeft aria-hidden className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={t("next")}
            disabled={edges.end}
            onClick={() => page(1)}
            className={arrow}
          >
            <ChevronRight aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>
      <ul
        ref={scroller}
        className={cn(
          "flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          // To the screen's edge and back, so a card slides out from under
          // the edge instead of being cut at the page's margin.
          !contained &&
            "-mx-8 scroll-px-8 px-8 max-md:-mx-5 max-md:scroll-px-5 max-md:px-5 xl:-mx-12 xl:scroll-px-12 xl:px-12",
        )}
      >
        {artists.map((artist, index) => (
          <li
            key={artist.id}
            className="relative w-[calc((100%-3.75rem)/6)] shrink-0 snap-start max-xl:w-[calc((100%-3rem)/5)] max-lg:w-[calc((100%-2.25rem)/4)] max-md:w-[calc((100%-1.5rem)/3)] max-sm:w-[44%]"
          >
            {/* Beside the link, over the photo's corner: see the button. */}
            {artist.profileId ? (
              <SaveProfileButton
                profileId={artist.profileId}
                ownerId={artist.id}
                name={artist.name}
                variant="photo"
                className="absolute top-1.5 right-1.5 z-[1]"
              />
            ) : null}
            <ProfileCardLink
              username={artist.username}
              data-shutter
              className="group/card focus-ring flex flex-col gap-2 rounded-[var(--fg-radius-xl)]"
            >
              <FgImage
                src={artist.cover}
                alt=""
                ratio="1/1"
                rounded="xl"
                revealIndex={index}
                sizes="(min-width: 1280px) 17vw, (min-width: 1024px) 20vw, (min-width: 768px) 25vw, (min-width: 640px) 33vw, 44vw"
                imageClassName="transition-transform duration-[var(--fg-dur-400)] ease-fg-out group-hover/card:scale-[1.04] motion-reduce:group-hover/card:scale-100"
              >
                {artist.favourite || !artist.rating ? (
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-bg-surface/95 px-2 py-0.5 text-meta font-semibold! text-text-primary shadow-[var(--shadow-sm)]">
                    {artist.favourite ? t("favourite") : t("new")}
                  </span>
                ) : null}
              </FgImage>
              <div className="flex flex-col gap-0.5 px-0.5">
                <span className="truncate text-body-sm font-semibold! text-text-primary">
                  {artist.name}
                </span>
                <span className="truncate text-meta text-text-secondary">
                  {artist.subtitle}
                </span>
                <span className="flex items-center gap-1 text-meta text-text-secondary">
                  <span className={cn(artist.priceFrom && "text-text-primary")}>
                    {artist.priceFrom
                      ? t("from", { price: artist.priceFrom })
                      : t("askPrice")}
                  </span>
                  {artist.rating ? (
                    <>
                      <span aria-hidden>·</span>
                      <Star aria-hidden className="size-2.5 fill-current" />
                      <span>
                        {artist.rating} ({artist.reviews})
                      </span>
                    </>
                  ) : null}
                </span>
              </div>
            </ProfileCardLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
