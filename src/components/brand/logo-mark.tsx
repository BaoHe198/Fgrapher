import { useId } from "react";

import { cn } from "@/lib/utils";

/** The photo frame, a rounded square, in the 200-unit drawing. */
export const LOGO_FRAME = { x: 26, y: 26, size: 116, radius: 26 } as const;
/** The play mark that steps out of the frame's lower right corner. */
export const LOGO_PLAY = "M112 100L112 178L178 139Z";
/** Line weight of both shapes. */
export const LOGO_STROKE = 24;
/** Width of the gap cut into the frame around the play mark: the mark's
 * own line plus 9 units clear on each side. */
export const LOGO_GAP = LOGO_STROKE + 18;

interface LogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * The Fgrapher logo (chosen 06/12/2026, option 2D on the design canvas): a
 * photo frame and a play mark stepping out of it, both drawn in outline.
 * Photos and video, one place.
 *
 * The colours come from the --logo-ink and --logo-accent tokens, which the
 * theme switches, so this renders the same on the server and in the browser
 * and needs no JavaScript. Where the play mark crosses the frame, the frame
 * is cut away by a mask rather than painted over in the background colour,
 * so the logo can sit on any surface.
 */
export function LogoMark({ size = 28, className }: LogoMarkProps) {
  // Two logos on one page (header and footer) each need their own mask.
  const maskId = `logo-gap-${useId()}`;

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={LOGO_STROKE}
      aria-hidden="true"
    >
      <mask
        id={maskId}
        maskUnits="userSpaceOnUse"
        x="0"
        y="0"
        width="200"
        height="200"
      >
        <rect width="200" height="200" fill="white" />
        <path
          d={LOGO_PLAY}
          fill="black"
          stroke="black"
          strokeWidth={LOGO_GAP}
        />
      </mask>
      <rect
        x={LOGO_FRAME.x}
        y={LOGO_FRAME.y}
        width={LOGO_FRAME.size}
        height={LOGO_FRAME.size}
        rx={LOGO_FRAME.radius}
        className="stroke-logo-ink"
        mask={`url(#${maskId})`}
      />
      <path d={LOGO_PLAY} className="stroke-logo-accent" />
    </svg>
  );
}
