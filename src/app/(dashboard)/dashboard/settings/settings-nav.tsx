"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useUserRoles } from "@/hooks/use-user-roles";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/dashboard/settings/profile", key: "profile" },
  { href: "/dashboard/settings/account", key: "account" },
  { href: "/dashboard/settings/roles", key: "roles" },
  { href: "/dashboard/settings/billing", key: "billing" },
  { href: "/dashboard/settings/notifications", key: "notifications" },
  { href: "/dashboard/settings/data", key: "data" },
] as const;

export function SettingsNav() {
  const pathname = usePathname();
  const t = useTranslations("dashboardSettings.nav");
  // A customer has no plan — CUSTOMER is free — so a Billing tab led to a
  // page about provider plans. Same rule as the sidebar's plan card.
  const { roles } = useUserRoles();
  const hasPlan = roles.some((role) => role !== "CUSTOMER" && role !== "ADMIN");
  // Someone with a provider or shop role edits what customers see in
  // "Trang của tôi"; Settings is about the account (project owner,
  // 20/11/2026). A customer has no such page, so keeps the Profile tab.
  const tabs = TABS.filter(
    (tab) =>
      (tab.key !== "billing" || hasPlan) && (tab.key !== "profile" || !hasPlan),
  );

  return (
    // Scrollbar hidden like TabsList: on a phone these five tabs scroll by
    // swipe, and always-on scrollbars drew a bar under the row.
    <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border-subtle [scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => {
        const isActive =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 px-4 py-3 text-body-md font-semibold! transition-colors duration-150",
              isActive
                ? "border-brand-primary text-text-primary"
                : "border-transparent text-text-secondary",
            )}
          >
            {t(tab.key)}
          </Link>
        );
      })}
    </div>
  );
}
