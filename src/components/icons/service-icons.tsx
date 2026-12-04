import type { Role } from "@prisma/client";
import type { ReactNode } from "react";

import { bigGlint, glint, MotionIcon } from "./motion-icon";

// One icon per service a visitor can look for, and one for "Tất cả". See
// motion-icon.tsx for how they are drawn and when they move.

const DRAWINGS: Partial<Record<Role | "ALL", ReactNode>> = {
  // Four tiles that pop one after another.
  ALL: (
    <>
      <rect
        className="i-tint i-c i-a i-pop"
        x="8"
        y="8"
        width="13"
        height="13"
        rx="4"
      />
      <rect
        className="i-tint i-c i-a i-pop i-d1"
        x="27"
        y="8"
        width="13"
        height="13"
        rx="4"
      />
      <rect
        className="i-tint i-c i-a i-pop i-d2"
        x="8"
        y="27"
        width="13"
        height="13"
        rx="4"
      />
      <rect
        className="i-fill i-c i-a i-pop i-d3"
        x="27"
        y="27"
        width="13"
        height="13"
        rx="4"
      />
    </>
  ),
  // A shutter press: the lens closes and the flash goes.
  PHOTOGRAPHER: (
    <>
      <path className="i-line i-c i-a i-flash" d="M41 3.5v6M38 6.5h6" />
      <g className="i-c i-a i-kick">
        <path
          className="i-tint"
          d="M8 17a4 4 0 0 1 4-4h4.2l2.1-3.2a2 2 0 0 1 1.7-.9h8a2 2 0 0 1 1.7.9l2.1 3.2H36a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z"
        />
        <circle className="i-paper" cx="24" cy="25" r="8" />
        <circle className="i-solid i-c i-a i-iris" cx="24" cy="25" r="3.6" />
        <circle className="i-dot" cx="34.5" cy="18.5" r="1.3" />
      </g>
    </>
  ),
  // Two reels turn and the record light blinks.
  VIDEOGRAPHER: (
    <>
      <path className="i-paper" d="M32 28.5l9-4.5v15l-9-4.5z" />
      <rect className="i-tint" x="7" y="22" width="25" height="18" rx="4" />
      <g className="i-c i-a i-spin">
        <circle className="i-paper" cx="14" cy="15" r="6" />
        <path d="M14 12v6M11 15h6" />
      </g>
      <g className="i-c i-a i-spin">
        <circle className="i-paper" cx="27" cy="16.5" r="4.5" />
        <path d="M27 14.3v4.4M24.8 16.5h4.4" />
      </g>
      <circle className="i-solid i-a i-blink" cx="13.5" cy="31" r="2.3" />
    </>
  ),
  // A lipstick twists up out of its case.
  MAKEUP_ARTIST: (
    <>
      <path className="i-fill i-c i-a i-rise" d="M20.5 22v-9.5l7-4.5v14z" />
      <rect className="i-paper" x="19" y="21" width="10" height="6.5" rx="1" />
      <rect
        className="i-tint"
        x="16.5"
        y="27"
        width="15"
        height="15"
        rx="2.5"
      />
      <path className="i-solid i-c i-a i-twinkle" d={bigGlint(37, 9.5)} />
      <path className="i-solid i-c i-a i-twinkle i-d2" d={glint(10.5, 17)} />
    </>
  ),
  // A viewfinder locks focus on a person.
  MODEL: (
    <>
      <g className="i-line i-c i-a i-focus">
        <path d="M7 14v-4a3 3 0 0 1 3-3h4" />
        <path d="M34 7h4a3 3 0 0 1 3 3v4" />
        <path d="M41 34v4a3 3 0 0 1-3 3h-4" />
        <path d="M14 41h-4a3 3 0 0 1-3-3v-4" />
      </g>
      <circle className="i-tint" cx="24" cy="18" r="5.5" />
      <path
        className="i-tint"
        d="M14.5 36.5c0-5.6 4.2-9 9.5-9s9.5 3.4 9.5 9z"
      />
    </>
  ),
  // A studio light fires twice.
  STUDIO: (
    <>
      <path className="i-tint" d="M14 13l14-5v20l-14-5z" />
      <path className="i-solid i-a i-lit" d="M14 13l14-5v20l-14-5z" />
      <path d="M14 13l14-5v20l-14-5z" />
      <rect className="i-paper" x="9" y="14.5" width="5" height="7" rx="1.5" />
      <path d="M20 25.5v15M20 33.5l-6.5 7.5M20 33.5l6.5 7.5" />
      <path
        className="i-line i-a i-strobe"
        d="M33 11.5l5-2.5M34 18h6M33 24.5l5 2.5"
      />
    </>
  ),
  // An outfit swings on its hanger.
  COSTUME_SHOP: (
    <g className="i-top i-a i-swing">
      <path d="M24 14.5v-2a3 3 0 1 0-3-3" />
      <path className="i-tint" d="M17 26.3l-4 15h22l-4-15z" />
      <path className="i-line" d="M14.4 36h19.2" />
      <path
        className="i-paper"
        d="M24 14.5l-13 8.5a1.8 1.8 0 0 0 1 3.3h24a1.8 1.8 0 0 0 1-3.3z"
      />
    </g>
  ),
  // A shopping bag hops and its lens winks.
  CAMERA_SHOP: (
    <g className="i-c i-a i-hop">
      <path
        className="i-tint"
        d="M10 17h28l-2 22a3 3 0 0 1-3 2.7H15a3 3 0 0 1-3-2.7z"
      />
      <path d="M18 21.5v-7a6 6 0 0 1 12 0v7" />
      <circle className="i-paper" cx="24" cy="31" r="5.5" />
      <circle className="i-solid i-c i-a i-iris" cx="24" cy="31" r="2.3" />
    </g>
  ),
};

interface ServiceIconProps {
  /** The service; null is "Tất cả". */
  role: Role | null;
  className?: string;
}

/** A service's icon. A role with no drawing of its own gets the grid. */
export function ServiceIcon({ role, className }: ServiceIconProps) {
  return (
    <MotionIcon className={className}>
      {(role && DRAWINGS[role]) ?? DRAWINGS.ALL}
    </MotionIcon>
  );
}
