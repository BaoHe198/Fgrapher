import type { ReactNode } from "react";

import { MotionIcon } from "./motion-icon";

// The phone tab bar's five places. See motion-icon.tsx for how they are
// drawn and when they move.

export type NavMotionIconName =
  "explore" | "search" | "saved" | "messages" | "account";

const DRAWINGS: Record<NavMotionIconName, ReactNode> = {
  // A compass needle swings round and settles.
  explore: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <path
        className="i-fill i-c i-a i-seek"
        d="M31 17l-4.2 9.8L17 31l4.2-9.8z"
      />
    </>
  ),
  // A magnifier sweeps across.
  search: (
    <g className="i-a i-slide">
      <path d="M30 30l10.5 10.5" />
      <circle className="i-tint" cx="20.5" cy="20.5" r="12.5" />
      <path className="i-line" d="M13.5 20a6.5 6.5 0 0 1 6.5-6.5" />
    </g>
  ),
  // The bookmark pops.
  saved: (
    <path
      className="i-fill i-c i-a i-pop"
      d="M13 9a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v32l-11-8-11 8z"
    />
  ),
  // Three dots, as while someone types.
  messages: (
    <>
      <path
        className="i-tint"
        d="M8 13a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H21l-8 7v-7a5 5 0 0 1-5-5z"
      />
      <circle className="i-solid i-c i-a i-pop" cx="17" cy="20.5" r="2" />
      <circle className="i-solid i-c i-a i-pop i-d1" cx="24" cy="20.5" r="2" />
      <circle className="i-solid i-c i-a i-pop i-d2" cx="31" cy="20.5" r="2" />
    </>
  ),
  // A nod of the head. The canvas drawing has a white head and a status dot
  // at the corner; a dot on a tab reads as "something new for you", so here
  // the dot is left off and the head carries the accent instead.
  account: (
    <>
      <circle className="i-tint" cx="24" cy="24" r="17" />
      <circle className="i-fill i-c i-a i-pop" cx="24" cy="19" r="5" />
      <path d="M13.5 36.5c2-4.5 6-6.5 10.5-6.5s8.5 2 10.5 6.5" />
    </>
  ),
};

interface NavMotionIconProps {
  name: NavMotionIconName;
  className?: string;
}

export function NavMotionIcon({ name, className }: NavMotionIconProps) {
  return <MotionIcon className={className}>{DRAWINGS[name]}</MotionIcon>;
}
