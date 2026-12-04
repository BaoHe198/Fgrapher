import type { ProfileCategory } from "@prisma/client";
import type { ReactNode } from "react";

import { glint, MotionIcon } from "./motion-icon";

// One icon per shooting style that has been drawn so far (the canvas's
// sixteen, then COMMERCIAL and DOCUMENTARY so a photographer's and a
// videographer's whole list has one; the rest have none yet and show
// nothing). See motion-icon.tsx for how they are drawn and when they move.

const DRAWINGS: Partial<Record<ProfileCategory, ReactNode>> = {
  // Two rings; the stone pops and glints.
  WEDDING: (
    <>
      <circle cx="18" cy="29" r="10" />
      <circle cx="30" cy="29" r="10" />
      <path className="i-fill i-c i-a i-pop" d="M30 10.5l4 4-4 5.5-4-5.5z" />
      <path className="i-solid i-c i-a i-twinkle" d={glint(41, 6)} />
      <path className="i-solid i-c i-a i-twinkle i-d2" d={glint(10, 9.5)} />
    </>
  ),
  // A framed portrait swings on its nail.
  PORTRAIT: (
    <>
      <g className="i-top i-a i-swing">
        <rect className="i-tint" x="9" y="8" width="30" height="34" rx="4" />
        <circle className="i-paper" cx="24" cy="20" r="5" />
        <path className="i-paper" d="M15 35.5c0-5 4-8 9-8s9 3 9 8z" />
      </g>
      <circle className="i-solid" cx="24" cy="6" r="2" />
    </>
  ),
  // A dress whose skirt flares.
  FASHION: (
    <>
      <path d="M19 6.5v5.5M29 6.5v5.5" />
      <path className="i-paper" d="M16.5 12h15l-2.5 8h-10z" />
      <path className="i-tint i-top i-a i-twirl" d="M19 20h10l8.5 20h-27z" />
      <path className="i-line" d="M19 20h10" />
    </>
  ),
  // A party popper goes off.
  EVENT: (
    <>
      <path className="i-tint" d="M8 40l8-20 12 12z" />
      <path className="i-line" d="M11.4 31.5l8.6 3.7" />
      <g className="i-bl i-a i-pop">
        <path d="M23 21c.5-4 3.8-4.8 3-9" />
        <path className="i-line" d="M30 29c4-.5 4.8-3.8 9-3" />
        <circle className="i-solid" cx="34" cy="14" r="1.8" />
        <circle className="i-dot" cx="39" cy="20" r="1.5" />
        <path className="i-solid" d={glint(18, 6)} />
      </g>
    </>
  ),
  // A boxed product hops.
  PRODUCT: (
    <>
      <path d="M15 43.5h18" />
      <g className="i-c i-a i-hop">
        <path className="i-tint" d="M24 8l14 7v16l-14 7-14-7V15z" />
        <path d="M10 15l14 7 14-7M24 22v16" />
        <path className="i-line" d="M17 11.5l14 7" />
      </g>
    </>
  ),
  // Steam rises from a bowl.
  FOOD: (
    <>
      <path className="i-line" d="M27 24l11-15M32.5 24l9.5-11" />
      <path className="i-tint" d="M8 24h32a16 16 0 0 1-32 0z" />
      <path d="M19 42.5h10" />
      <path className="i-a i-steam" d="M14 19c-2-2.5 2-4 0-6.5" />
      <path className="i-a i-steam i-d2" d="M21 19c-2-2.5 2-4 0-6.5" />
    </>
  ),
  // The sun comes up over the hills.
  LANDSCAPE: (
    <>
      <circle className="i-fill i-a i-dip" cx="35" cy="12" r="4.5" />
      <path className="i-tint" d="M4 40l13-22 8 13 5-7 14 16z" />
    </>
  ),
  // Windows light up along a street.
  STREET: (
    <>
      <rect className="i-tint" x="8" y="10" width="15" height="30" rx="2" />
      <rect className="i-paper" x="23" y="21" width="17" height="19" rx="2" />
      <path d="M5 40h38" />
      <rect
        className="i-solid i-a i-blink"
        x="12"
        y="15"
        width="3"
        height="3"
        rx=".6"
      />
      <rect
        className="i-solid i-a i-blink i-d2"
        x="17"
        y="15"
        width="3"
        height="3"
        rx=".6"
      />
      <rect
        className="i-solid i-a i-blink i-d3"
        x="12"
        y="22"
        width="3"
        height="3"
        rx=".6"
      />
      <rect
        className="i-solid i-a i-blink i-d1"
        x="17"
        y="22"
        width="3"
        height="3"
        rx=".6"
      />
      <rect
        className="i-solid i-a i-blink i-d2"
        x="28"
        y="27"
        width="3"
        height="3"
        rx=".6"
      />
      <rect
        className="i-solid i-a i-blink"
        x="33"
        y="27"
        width="3"
        height="3"
        rx=".6"
      />
    </>
  ),
  // A graduation cap; the tassel swings.
  YEARBOOK: (
    <>
      <path
        className="i-paper"
        d="M13 21v9.5c0 3 5 5.5 11 5.5s11-2.5 11-5.5V21"
      />
      <path className="i-tint" d="M24 10l19 8-19 8-19-8z" />
      <g className="i-top i-a i-swing">
        <path d="M43 18v10" />
        <circle className="i-solid" cx="43" cy="31" r="2.6" />
      </g>
    </>
  ),
  // A nón lá tips in greeting (the long dress itself is lost at this size).
  AO_DAI: (
    <g className="i-c i-a i-tilt">
      <path d="M12 33c2 9.5 22 9.5 24 0" />
      <path className="i-tint" d="M24 9L5 31c7 4 31 4 38 0z" />
      <path className="i-line" d="M17.3 18.5c4 1.6 9.4 1.6 13.4 0" />
      <path className="i-line" d="M11.5 25.5c7 2.4 18 2.4 25 0" />
    </g>
  ),
  // A clapperboard snaps shut.
  MUSIC_VIDEO: (
    <>
      <rect className="i-tint" x="7" y="20" width="34" height="20" rx="3" />
      <g className="i-bl i-a i-clap">
        <rect
          className="i-paper"
          x="7"
          y="10.5"
          width="34"
          height="7.5"
          rx="2"
        />
        <path d="M15.5 10.5l-3 7.5M24 10.5l-3 7.5M32.5 10.5l-3 7.5" />
      </g>
      <circle className="i-solid" cx="20.5" cy="34" r="2.5" />
      <circle className="i-solid" cx="28" cy="32" r="2.5" />
      <path className="i-line" d="M23 34v-8l7.5-2v8" />
    </>
  ),
  // Smoke drifts from a house's chimney.
  REAL_ESTATE: (
    <>
      <rect className="i-paper" x="30.5" y="9" width="4.5" height="10" rx="1" />
      <path
        className="i-tint"
        d="M8 22L24 8.5 40 22v16a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z"
      />
      <circle className="i-paper" cx="24" cy="20" r="2.4" />
      <rect className="i-fill" x="20.5" y="29" width="7" height="11" rx="1" />
      <path className="i-a i-steam" d="M32.7 6.5c-1.6-1.4 1.6-2.6 0-4" />
    </>
  ),
  // A briefcase whose clasp pops.
  CORPORATE: (
    <>
      <path d="M18 15v-3a2.5 2.5 0 0 1 2.5-2.5h7A2.5 2.5 0 0 1 30 12v3" />
      <rect className="i-tint" x="6" y="15" width="36" height="24" rx="4" />
      <path d="M6 25.5h36" />
      <rect
        className="i-fill i-c i-a i-pop"
        x="20.5"
        y="22"
        width="7"
        height="7"
        rx="1.6"
      />
    </>
  ),
  // A balloon bobs.
  KIDSWEAR: (
    <g className="i-c i-a i-float">
      <ellipse className="i-tint" cx="24" cy="18" rx="10.5" ry="12" />
      <path className="i-line" d="M18.5 12.5c-1.6 1.8-2.3 3.8-2.2 6" />
      <path className="i-dot" d="M24 30l-2.4 3.2h4.8z" />
      <path d="M24 33.2c-3 3 3 5.5 0 9" />
    </g>
  ),
  // A mask tips from side to side.
  COSPLAY: (
    <g className="i-c i-a i-tilt">
      <path
        className="i-tint"
        d="M6 20c6-4 12-4 18 0 6-4 12-4 18 0 0 9-4.5 14-10 14-4 0-6-3-8-6-2 3-4 6-8 6-5.5 0-10-5-10-14z"
      />
      <ellipse className="i-paper" cx="15.5" cy="24.5" rx="3.8" ry="2.6" />
      <ellipse className="i-paper" cx="32.5" cy="24.5" rx="3.8" ry="2.6" />
      <path className="i-line" d="M40 18c.5-4 2.5-6.5 5-8" />
      <path className="i-line" d="M36.5 17c0-4 1.2-6.5 3-8.5" />
    </g>
  ),
  // A paper fan waves.
  HISTORICAL: (
    <g className="i-bottom i-a i-tilt">
      <path className="i-tint" d="M24 40L5 29A22 22 0 0 1 43 29z" />
      <path d="M24 40L13 21M24 40V18M24 40l11-19" />
      <path className="i-line" d="M13.6 34A12 12 0 0 1 34.4 34" />
      <circle className="i-dot" cx="24" cy="40" r="1.8" />
    </g>
  ),
  // A megaphone; its sound blinks.
  COMMERCIAL: (
    <>
      <path className="i-tint" d="M8 19.5h7.5l16.5-8.5v26l-16.5-8.5H8z" />
      <path d="M12.5 28.5l2.5 9.5h5l-2.2-8.4" />
      <path
        className="i-line i-a i-blink"
        d="M37 18.5c1.8 1.5 2.7 3.3 2.7 5.5s-.9 4-2.7 5.5"
      />
    </>
  ),
  // A page of notes; the line being written slides.
  DOCUMENTARY: (
    <>
      <path className="i-tint" d="M11 6h17l9 9v27H11z" />
      <path d="M28 6v9h9" />
      <path d="M17 24h14M17 30h14" />
      <path className="i-line i-a i-slide" d="M17 36h8" />
    </>
  ),
};

/** Whether a style has been drawn: a list reserves the icon's place only
 *  when at least one of its rows will fill it. */
export const hasStyleIcon = (category: ProfileCategory) => category in DRAWINGS;

interface StyleIconProps {
  category: ProfileCategory;
  className?: string;
}

/** A shooting style's icon, or nothing for a style not drawn yet. */
export function StyleIcon({ category, className }: StyleIconProps) {
  const drawing = DRAWINGS[category];
  if (!drawing) return null;
  return <MotionIcon className={className}>{drawing}</MotionIcon>;
}
