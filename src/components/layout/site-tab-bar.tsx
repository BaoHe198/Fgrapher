"use client";

import {
  Bookmark,
  Compass,
  MessageCircle,
  Search,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { useMessaging } from "@/components/providers/messaging-provider";
import { useUserRoles } from "@/hooks/use-user-roles";
import { isSiteLinkActive } from "@/lib/site-nav";
import {
  showsSiteTabBar,
  TAB_BAR_AT_TOP,
  tabBarAfterScroll,
} from "@/lib/site-tab-bar";
import { cn } from "@/lib/utils";

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

/**
 * A phone's bottom tab bar on the public pages a visitor browses from, as
 * on Airbnb's mobile site (owner, 03/12/2026): the places they go most are
 * one thumb away instead of two taps into the menu.
 *
 * It slides off while the page is read downward and back when the visitor
 * turns around (lib/site-tab-bar.ts holds both rules). The spacer keeps
 * the footer's last line clear of it, and is the footer's colour so the
 * page does not end on a strip of another one.
 */
export function SiteTabBar() {
  const pathname = usePathname();
  if (!showsSiteTabBar(pathname)) return null;
  // Keyed by page: a new page starts with the bar showing.
  return <Bar key={pathname} pathname={pathname} />;
}

function Bar({ pathname }: { pathname: string }) {
  const t = useTranslations("nav");
  const { isAuthenticated } = useUserRoles();
  const messaging = useMessaging();
  const [hidden, setHidden] = useState(false);
  const scroll = useRef(TAB_BAR_AT_TOP);

  useEffect(() => {
    const at = Math.max(0, window.scrollY);
    scroll.current = { ...TAB_BAR_AT_TOP, lastY: at, turnY: at };
    const onScroll = () => {
      scroll.current = tabBarAfterScroll(scroll.current, window.scrollY);
      setHidden(scroll.current.hidden);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const tabs: Tab[] = [
    { href: "/", label: t("tabBar.explore"), icon: Compass },
    { href: "/browse", label: t("tabBar.search"), icon: Search },
    { href: "/saved", label: t("tabBar.saved"), icon: Bookmark },
    ...(isAuthenticated
      ? [
          {
            href: "/dashboard/messages",
            label: t("tabBar.messages"),
            icon: MessageCircle,
            badge: messaging.unreadCount,
          },
          { href: "/dashboard", label: t("tabBar.account"), icon: UserRound },
        ]
      : [{ href: "/login", label: t("tabBar.signin"), icon: UserRound }]),
  ];

  return (
    <>
      <div
        aria-hidden
        className="h-[calc(4rem+env(safe-area-inset-bottom))] bg-bg-surface md:hidden"
      />
      <nav
        aria-label={t("tabBar.label")}
        inert={hidden}
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border-subtle bg-surface-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md transition-transform duration-[var(--fg-dur-200)] ease-fg-in-out motion-reduce:transition-none md:hidden",
          hidden && "translate-y-full",
        )}
      >
        <ul
          className={cn(
            "mx-auto grid max-w-xl",
            tabs.length === 5 ? "grid-cols-5" : "grid-cols-4",
          )}
        >
          {tabs.map((tab) => {
            const active = isSiteLinkActive(tab.href, pathname);
            const Icon = tab.icon;
            return (
              <li key={tab.href} className="min-w-0">
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] leading-tight font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-focus",
                    active ? "text-brand-primary" : "text-text-secondary",
                  )}
                >
                  <span className="relative">
                    {/* The tab you are on is drawn a little heavier, the
                        way Airbnb's is (2px against 1.5px). */}
                    <Icon
                      aria-hidden
                      className={cn("size-6", active && "stroke-[2px]")}
                    />
                    {tab.badge ? (
                      <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                        {tab.badge > 9 ? "9+" : tab.badge}
                      </span>
                    ) : null}
                  </span>
                  <span className="w-full truncate text-center">
                    {tab.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
