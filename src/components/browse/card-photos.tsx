"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { CloudinaryImage } from "@/components/ui/cloudinary-image";
import { cn } from "@/lib/utils";

// An artist card's photos, to swipe through without opening the profile, as
// on Airbnb's listing cards (owner, 03/12/2026).
//
// Two pieces, because the card is one link and a button cannot sit in a
// link: the strip of photos goes inside the link (a tap anywhere on it still
// opens the profile, a sideways swipe moves the photos), and the arrows for
// a mouse sit beside the link, over the same square. The arrows find the
// strip through the card they share.

const STRIP = "[data-photo-strip]";
/** How long a strip must have been still before it is checked: longer than
 *  the gap between two frames of a slow glide, shorter than a pause to look. */
const REST_AFTER_MS = 160;

function photoIndex(strip: HTMLElement) {
  return strip.clientWidth > 0
    ? Math.round(strip.scrollLeft / strip.clientWidth)
    : 0;
}

interface CardPhotoStripProps {
  /** Approved photos only, the cover first. One or more. */
  photos: string[];
  /** The card is on the first screen: its cover is fetched ahead of scripts. */
  eager: boolean;
  /** How wide the card really is; the browser picks the file from this. */
  sizes: string;
}

export function CardPhotoStrip({ photos, eager, sizes }: CardPhotoStripProps) {
  const [index, setIndex] = useState(0);
  // How far along the photos have been asked for. Only the cover at first: a
  // card costs one photo until someone shows interest in it. A mouse over the
  // card fetches the second; after that the strip stays one photo ahead of
  // the one on screen, so a swipe never lands on an empty square.
  const [reach, setReach] = useState(0);
  const touching = useRef(false);
  const resting = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resting.current) clearTimeout(resting.current);
    },
    [],
  );

  // The browser brings a swipe to rest on a photo by itself (scroll snap).
  // This is for when it does not: a strip found between two photos once it
  // has stopped moving, with no finger on it, is slid to the nearer one. In
  // a browser driven by test tooling a flick could end exactly where the
  // finger left it (03/12/2026); nothing should depend on that never
  // happening on someone's phone.
  const restOnAPhoto = (strip: HTMLElement) => {
    if (resting.current) clearTimeout(resting.current);
    resting.current = setTimeout(() => {
      const slide = strip.children[photoIndex(strip)];
      if (touching.current || !slide) return;
      const off =
        slide.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      if (Math.abs(off) <= 1) return;
      strip.scrollBy({
        left: off,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    }, REST_AFTER_MS);
  };

  const several = photos.length > 1;

  return (
    <span className="relative block aspect-square overflow-hidden rounded-[var(--fg-radius-xl)] bg-bg-sunken">
      <span
        data-photo-strip
        onScroll={(event) => {
          const now = photoIndex(event.currentTarget);
          setIndex(now);
          setReach((before) => Math.max(before, now + 1));
          restOnAPhoto(event.currentTarget);
        }}
        onTouchStart={() => {
          touching.current = true;
        }}
        onTouchEnd={(event) => {
          touching.current = false;
          restOnAPhoto(event.currentTarget);
        }}
        onTouchCancel={(event) => {
          touching.current = false;
          restOnAPhoto(event.currentTarget);
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") {
            setReach((before) => Math.max(before, 1));
          }
        }}
        className={cn(
          "flex size-full",
          // Sideways only, and a swipe that reaches the last photo stops
          // there: it must not carry on into the browser's "back" gesture.
          several &&
            "snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {photos.map((url, at) => (
          <span
            key={url}
            className="relative block size-full shrink-0 snap-start snap-always overflow-hidden"
          >
            {at <= reach ? (
              <CloudinaryImage
                src={url}
                alt=""
                fill
                // Not next/image's own `priority`: since Next 16 that only
                // adds a preload link with no fetch priority, and on the live
                // site the first card's photo (the largest thing on Tìm kiếm
                // F) queued behind the page's scripts for 1.7 s on a slow
                // connection. Only the cover is ever fetched ahead.
                loading={at === 0 && !eager ? "lazy" : "eager"}
                fetchPriority={at === 0 && eager ? "high" : "auto"}
                sizes={sizes}
                className="object-cover transition-transform duration-[var(--fg-dur-400)] ease-fg-out group-hover/card:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover/card:scale-100"
              />
            ) : null}
          </span>
        ))}
      </span>
      {several ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5"
        >
          {photos.map((url, at) => (
            <span
              key={url}
              className={cn(
                "size-1.5 rounded-full bg-white shadow-[0_0_2px_rgb(0_0_0/0.45)] transition-opacity duration-[var(--fg-dur-150)] ease-fg-out motion-reduce:transition-none",
                at === index ? "opacity-100" : "opacity-55",
              )}
            />
          ))}
        </span>
      ) : null}
    </span>
  );
}

const ARROW =
  "pointer-events-auto grid size-8 place-items-center rounded-full bg-bg-surface/95 text-text-primary opacity-0 shadow-[var(--shadow-sm)] transition-[opacity,scale] duration-[var(--fg-dur-150)] ease-fg-out hover:scale-105 group-hover/card:opacity-100 motion-reduce:transition-none motion-reduce:hover:scale-100";

/**
 * Previous and next, for a mouse: they appear when the pointer is over the
 * card. A finger swipes the photos themselves, so a touch screen has none.
 * They are not tab stops and not announced: the card stays one link (and
 * its save button) to a keyboard and a screen reader, and every photo is on
 * the profile the link opens.
 */
export function CardPhotoArrows({ count }: { count: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const strip = ref.current?.parentElement?.querySelector<HTMLElement>(STRIP);
    if (!strip) return;
    const read = () => setIndex(photoIndex(strip));
    strip.addEventListener("scroll", read, { passive: true });
    return () => strip.removeEventListener("scroll", read);
  }, []);

  const step = (by: -1 | 1) => {
    const strip = ref.current?.parentElement?.querySelector<HTMLElement>(STRIP);
    if (!strip) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.scrollBy({
      left: by * strip.clientWidth,
      behavior: still ? "auto" : "smooth",
    });
  };

  return (
    <span
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-[1] hidden aspect-square items-center justify-between px-2 [@media(hover:hover)_and_(pointer:fine)]:flex"
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={() => step(-1)}
        className={cn(ARROW, index === 0 && "invisible")}
      >
        <ChevronLeft className="size-4" />
      </button>
      <button
        type="button"
        tabIndex={-1}
        onClick={() => step(1)}
        className={cn(ARROW, index >= count - 1 && "invisible")}
      >
        <ChevronRight className="size-4" />
      </button>
    </span>
  );
}
