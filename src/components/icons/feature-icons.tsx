import type { ReactNode } from "react";

import { glint, MotionIcon } from "./motion-icon";

// The places and actions of the site, beyond the phone tab bar's five
// (nav-motion-icons.tsx): the header's tabs, the account menu's rows, the
// bell, and the buttons that save, share and filter. See motion-icon.tsx
// for how they are drawn and when they move.
//
// The first eleven are the canvas's own. `about`, `help`, `globe`, `card`
// and `board` were drawn afterwards in the same manner (04/12/2026), because
// a menu with an icon on some rows and a library's line icon on the others
// reads as two menus. The last six (`home` to `orders`) came with the
// dashboard's menu, the same day and for the same reason.

export type FeatureIconName =
  | "bell"
  | "calendar"
  | "booking"
  | "place"
  | "map"
  | "review"
  | "verified"
  | "share"
  | "heart"
  | "filter"
  | "settings"
  | "about"
  | "help"
  | "globe"
  | "card"
  | "board"
  | "home"
  | "jobs"
  | "admin"
  | "requests"
  | "add"
  | "orders";

// The sheet both calendar icons start from.
const CALENDAR = (
  <>
    <rect className="i-tint" x="7" y="10" width="34" height="31" rx="5" />
    <path d="M7 19.5h34M16 6v7M32 6v7" />
  </>
);

const DRAWINGS: Record<FeatureIconName, ReactNode> = {
  // The bell swings. The canvas drawing has a dot at its shoulder; where the
  // bell is used the real count sits there, so the dot is left off.
  bell: (
    <g className="i-top i-a i-swing">
      <path d="M24 12V8.5" />
      <path
        className="i-tint"
        d="M12 33c2.5-2.5 3.5-5.5 3.5-10v-3a8.5 8.5 0 0 1 17 0v3c0 4.5 1 7.5 3.5 10z"
      />
      <circle className="i-solid" cx="24" cy="37.5" r="2.5" />
    </g>
  ),
  // The chosen day pops.
  calendar: (
    <>
      {CALENDAR}
      <circle className="i-dot" cx="15.5" cy="26.5" r="1.7" />
      <circle className="i-dot" cx="24" cy="26.5" r="1.7" />
      <circle className="i-dot" cx="32.5" cy="26.5" r="1.7" />
      <circle className="i-dot" cx="15.5" cy="34" r="1.7" />
      <circle className="i-solid i-c i-a i-pop" cx="24" cy="34" r="3.6" />
      <circle className="i-dot" cx="32.5" cy="34" r="1.7" />
    </>
  ),
  // The tick of a confirmed booking appears.
  booking: (
    <>
      {CALENDAR}
      <path className="i-line i-c i-a i-pop" d="M16.5 30l5 5 10-10.5" />
    </>
  ),
  // A pin drops onto its spot.
  place: (
    <>
      <path className="i-line" d="M18.5 45h11" />
      <g className="i-c i-a i-hop">
        <path
          className="i-tint"
          d="M24 42c-7-8-12-13.5-12-20a12 12 0 0 1 24 0c0 6.5-5 12-12 20z"
        />
        <circle className="i-solid" cx="24" cy="22" r="4.2" />
      </g>
    </>
  ),
  // A folded map; the destination pops.
  map: (
    <>
      <path className="i-tint" d="M6 12l12-4 12 4 12-4v28l-12 4-12-4-12 4z" />
      <path d="M18 8v28M30 12v28" />
      <path className="i-line" d="M11 31c3-6 6-2 9-6s6-4 10-2 5-4 7-6" />
      <circle className="i-solid i-c i-a i-pop" cx="37" cy="16" r="2.6" />
    </>
  ),
  // The star pops and glints.
  review: (
    <>
      <path
        className="i-fill i-c i-a i-pop"
        d="M24 7.5l4.2 11.2 12 .6-9.3 7.4 3.1 11.6L24 31.7l-10 6.6 3.1-11.6-9.3-7.4 12-.6z"
      />
      <path className="i-solid i-c i-a i-twinkle i-d2" d={glint(41, 5.5)} />
    </>
  ),
  // The tick appears on the shield.
  verified: (
    <>
      <path
        className="i-tint"
        d="M24 6l15 5.5v11c0 9-6 15.5-15 19.5-9-4-15-10.5-15-19.5v-11z"
      />
      <path className="i-line i-c i-a i-pop" d="M17 24l5 5 9.5-10" />
    </>
  ),
  // The arrow lifts out of the tray.
  share: (
    <>
      <rect className="i-tint" x="10" y="22" width="28" height="19" rx="4" />
      <g className="i-a i-float">
        <path className="i-line" d="M24 30V7.5M16.5 14.5L24 7l7.5 7.5" />
      </g>
    </>
  ),
  // The heart beats.
  heart: (
    <path
      className="i-fill i-c i-a i-beat"
      d="M24 40C13 32 7 26 7 18.5A8.5 8.5 0 0 1 24 15a8.5 8.5 0 0 1 17 3.5C41 26 35 32 24 40z"
    />
  ),
  // The knobs slide along their rails.
  filter: (
    <>
      <path d="M7 14h34M7 24h34M7 34h34" />
      <circle className="i-fill i-a i-slide" cx="17" cy="14" r="4" />
      <circle className="i-paper i-a i-slideb" cx="31" cy="24" r="4" />
      <circle className="i-paper i-a i-slide i-d1" cx="21" cy="34" r="4" />
    </>
  ),
  // The cog makes one turn.
  settings: (
    <g className="i-c i-a i-spin">
      <path
        className="i-thick"
        d="M36 24h5.5M32.5 32.5l3.9 3.9M24 36v5.5M15.5 32.5l-3.9 3.9M12 24H6.5M15.5 15.5l-3.9-3.9M24 12V6.5M32.5 15.5l3.9-3.9"
      />
      <circle className="i-tint" cx="24" cy="24" r="12.5" />
      <circle className="i-solid" cx="24" cy="24" r="4.2" />
    </g>
  ),
  // An "i"; its dot pops.
  about: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <path d="M24 22.5v10.5" />
      <circle className="i-solid i-c i-a i-pop" cx="24" cy="15.5" r="2.6" />
    </>
  ),
  // A question mark; its dot pops.
  help: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <path d="M18.5 19a5.5 5.5 0 0 1 11 0c0 3.2-5.5 4-5.5 8.5" />
      <circle className="i-solid i-c i-a i-pop" cx="24" cy="34" r="2.4" />
    </>
  ),
  // A globe; its meridian turns.
  globe: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <path d="M7 24h34" />
      <path
        className="i-line i-c i-a i-twirl"
        d="M24 7c-5 4.5-7.5 10-7.5 17s2.5 12.5 7.5 17c5-4.5 7.5-10 7.5-17S29 11.5 24 7z"
      />
    </>
  ),
  // A payment card; the name on it slides.
  card: (
    <>
      <rect className="i-tint" x="5" y="11" width="38" height="27" rx="5" />
      <path d="M5 19.5h38" />
      <path className="i-line i-a i-slide" d="M11.5 30h9" />
      <circle className="i-dot" cx="35" cy="30" r="1.8" />
    </>
  ),
  // Two pinned pictures; the sun on the front one pops.
  board: (
    <>
      <rect className="i-paper" x="14" y="6" width="27" height="25" rx="4" />
      <rect className="i-tint" x="7" y="15" width="28" height="27" rx="4" />
      <path d="M9.5 37.5l7-7.5 5 5 3.5-3.5 7.5 8" />
      <circle className="i-solid i-c i-a i-pop" cx="16" cy="23" r="2.8" />
    </>
  ),
  // A house; its door pops.
  home: (
    <>
      <path
        className="i-tint"
        d="M8 22L24 7.5 40 22v16a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z"
      />
      <path
        className="i-fill i-bottom i-a i-pop"
        d="M19.5 41V31a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v10z"
      />
    </>
  ),
  // A briefcase; its clasp pops.
  jobs: (
    <>
      <path d="M18 14v-3a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3" />
      <rect className="i-tint" x="6" y="14" width="36" height="26" rx="5" />
      <path d="M6 25.5h36" />
      <rect
        className="i-fill i-c i-a i-pop"
        x="20"
        y="21.5"
        width="8"
        height="8"
        rx="2.5"
      />
    </>
  ),
  // The shield again, with a keyhole in place of the tick; the keyhole pops.
  admin: (
    <>
      <path
        className="i-tint"
        d="M24 6l15 5.5v11c0 9-6 15.5-15 19.5-9-4-15-10.5-15-19.5v-11z"
      />
      <g className="i-c i-a i-pop">
        <circle className="i-solid" cx="24" cy="20" r="3.8" />
        <path className="i-line" d="M24 23v7.5" />
      </g>
    </>
  ),
  // A clipboard; the first line of the brief slides.
  requests: (
    <>
      <rect className="i-tint" x="9" y="9" width="30" height="33" rx="5" />
      <rect className="i-paper" x="17" y="5" width="14" height="8" rx="3" />
      <path className="i-line i-a i-slide" d="M16.5 22h11" />
      <path d="M16.5 28.5h15M16.5 35h9" />
    </>
  ),
  // A plus in a ring; the plus pops.
  add: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <path className="i-line i-c i-a i-pop" d="M24 15.5v17M15.5 24h17" />
    </>
  ),
  // A parcel; its lid lifts at one side and shuts.
  orders: (
    <>
      <path
        className="i-tint"
        d="M9 19h30v19a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z"
      />
      <path d="M19 29.5h10" />
      <g className="i-bl i-a i-clap">
        <rect
          className="i-fill"
          x="6"
          y="10.5"
          width="36"
          height="8.5"
          rx="3"
        />
      </g>
    </>
  ),
};

interface FeatureIconProps {
  name: FeatureIconName;
  className?: string;
}

export function FeatureIcon({ name, className }: FeatureIconProps) {
  return <MotionIcon className={className}>{DRAWINGS[name]}</MotionIcon>;
}
