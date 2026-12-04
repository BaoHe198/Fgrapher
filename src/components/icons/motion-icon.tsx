import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

// Motion icons: the icons drawn for Fgrapher on a Claude Design canvas and
// approved by the owner (04/12/2026), in place of a library's line icons on
// the places a visitor chooses from: the service tabs, the role rails, the
// phone's tab bar, the home page's style tiles.
//
// Every icon is one 48-unit square: an ink outline, a pale tint mixed from
// the accent, and one accent detail that moves. The look and the motion are
// the `.fg-icon` rules in globals.css; a drawing only names its parts
// (`i-tint`, `i-line`…) and which motion a part has (`i-a i-pop`…).
//
// A motion plays once, when an ancestor carries `fg-icon-on` (the tab is
// the chosen one, so also as the page arrives) or `fg-icon-hover` and a
// mouse is over it. Nothing here needs the browser's script: these are
// plain components, usable from a Server Component.

interface MotionIconProps {
  /** Size it here (`size-8`); the line scales with the drawing. */
  className?: string;
  children: ReactNode;
}

/** The square every motion icon is drawn in. Always decorative: the label
 *  beside it says what it is. */
export function MotionIcon({ className, children }: MotionIconProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      className={cn("fg-icon", className)}
    >
      {children}
    </svg>
  );
}

/** A small four-point glint whose top point is at (x, y). */
export const glint = (x: number, y: number) =>
  `M${x} ${y}c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z`;

/** The larger glint beside the lipstick. */
export const bigGlint = (x: number, y: number) =>
  `M${x} ${y}c.4 2.2 1.3 3.1 3.5 3.5-2.2.4-3.1 1.3-3.5 3.5-.4-2.2-1.3-3.1-3.5-3.5 2.2-.4 3.1-1.3 3.5-3.5z`;
