import Link from "next/link";

import { LogoMark } from "@/components/brand/logo-mark";
import { cn } from "@/lib/utils";

interface LogoFullProps {
  size?: number;
  className?: string;
  href?: string;
}

export function LogoFull({ size = 28, className, href = "/" }: LogoFullProps) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <LogoMark size={size} />
      {/* The name is set in Lexend, the body font, not the display font the
        headings use: its round, even strokes match the logo's outline
        (owner's choice, 06/12/2026). */}
      <span className="font-sans text-[1.5rem] leading-[1.3] font-semibold text-text-primary">
        Fgrapher
      </span>
    </Link>
  );
}
