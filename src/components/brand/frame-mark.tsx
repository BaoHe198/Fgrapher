import { useId } from "react";

import { LOGO_FRAME, LOGO_PLAY } from "@/components/brand/logo-mark";
import { cn } from "@/lib/utils";

const STROKE = 16;

/**
 * The Fgrapher logomark's shape (photo frame and play mark), outline only,
 * in one colour, for empty states where a photograph or a video is meant
 * to go.
 *
 * Replaces lucide's ImageOff at those call sites. A crossed-out picture
 * is a negative symbol — it reads as "this image is broken" — where the
 * actual message is "a photograph belongs here, add one". An empty frame
 * says that, and it says it in the brand's own shape.
 *
 * Uses currentColor rather than the logo's colours, so it inherits whatever
 * muted tone its container already has. The play mark is fainter, and a
 * mask cuts the frame where the two meet, as on the logo.
 */
export function FrameMark({
  size = 44,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const maskId = `frame-gap-${useId()}`;

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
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
        <rect width="200" height="200" fill="white" stroke="none" />
        <path
          d={LOGO_PLAY}
          fill="black"
          stroke="black"
          strokeWidth={STROKE + 18}
        />
      </mask>
      <rect
        x={LOGO_FRAME.x}
        y={LOGO_FRAME.y}
        width={LOGO_FRAME.size}
        height={LOGO_FRAME.size}
        rx={LOGO_FRAME.radius}
        mask={`url(#${maskId})`}
      />
      <path d={LOGO_PLAY} opacity={0.45} />
    </svg>
  );
}
