"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ComponentProps } from "react";

import { useIsComputer } from "@/hooks/use-is-computer";

type ProfileCardLinkProps = Omit<
  ComponentProps<typeof Link>,
  "href" | "target" | "rel"
> & {
  username: string;
};

/**
 * The link an artist's card is: to their profile, and on a computer in a new
 * tab (owner, 04/12/2026, after Airbnb's listing cards), so the list being
 * compared, with its filters and how far it was scrolled, stays where it
 * was. On a phone it opens in place, where the back gesture does that job.
 *
 * The first HTML has no `target` (the server cannot know the device); it is
 * added once the page is live, before anyone can have pressed a card.
 */
export function ProfileCardLink({
  username,
  children,
  "aria-label": label,
  ...rest
}: ProfileCardLinkProps) {
  const t = useTranslations("sharedComponents.profileCardLink");
  const newTab = useIsComputer();

  return (
    <Link
      href={`/profile/${username}`}
      aria-label={label && newTab ? t("labelNewTab", { label }) : label}
      {...(newTab ? { target: "_blank", rel: "noopener" } : null)}
      {...rest}
    >
      {children}
      {/* Said to a screen reader, which cannot see a tab open. */}
      {newTab && !label ? <span className="sr-only">{t("newTab")}</span> : null}
    </Link>
  );
}
