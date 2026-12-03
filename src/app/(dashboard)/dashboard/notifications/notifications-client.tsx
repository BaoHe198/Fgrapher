"use client";

import { ListSkeleton } from "@/components/ui/skeleton";
import type { Notification, NotificationType } from "@prisma/client";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { notificationHref } from "@/lib/notifications/href";
import { LoadFailed } from "@/components/ui/load-failed";
import { apiGet } from "@/lib/api-get";

type FilterTab =
  "ALL" | "UNREAD" | "BOOKINGS" | "ORDERS" | "MESSAGES" | "SOCIAL";

const BASE_TAB_VALUES: FilterTab[] = ["ALL", "UNREAD", "BOOKINGS", "MESSAGES"];

type TabGroup = "BOOKINGS" | "ORDERS" | "MESSAGES" | "SOCIAL" | "OTHER";

// Feature-flag state comes in as props from page.tsx — this Client
// Component must not import lib/features.ts (→ lib/env.ts).
function tabValues(marketplaceEnabled: boolean, socialFeedEnabled: boolean) {
  return [
    ...BASE_TAB_VALUES,
    ...(marketplaceEnabled ? (["ORDERS"] as FilterTab[]) : []),
    ...(socialFeedEnabled ? (["SOCIAL"] as FilterTab[]) : []),
  ];
}

function typeGroup(
  marketplaceEnabled: boolean,
  socialFeedEnabled: boolean,
): Record<NotificationType, TabGroup> {
  const social = (g: TabGroup): TabGroup => (socialFeedEnabled ? g : "OTHER");
  const shop = (g: TabGroup): TabGroup => (marketplaceEnabled ? g : "OTHER");
  return {
    BOOKING_REQUEST: "BOOKINGS",
    BOOKING_CONFIRMED: "BOOKINGS",
    BOOKING_DECLINED: "BOOKINGS",
    BOOKING_CANCELLED: "BOOKINGS",
    BOOKING_REMINDER: "BOOKINGS",
    AVAILABILITY_REMINDER: "BOOKINGS",
    BOOKING_RESCHEDULE_PROPOSED: "BOOKINGS",
    BOOKING_COMPLETED: "BOOKINGS",
    NEW_MESSAGE: "MESSAGES",
    NEW_FOLLOWER: social("SOCIAL"),
    NEW_REVIEW: "OTHER",
    NEW_LIKE: social("SOCIAL"),
    NEW_COMMENT: social("SOCIAL"),
    SUBSCRIPTION_ACTIVE: "OTHER",
    SUBSCRIPTION_EXPIRING: "OTHER",
    SUBSCRIPTION_CANCELLED: "OTHER",
    PAYMENT_FAILED: "OTHER",
    NEW_ORDER: shop("ORDERS"),
    ORDER_CONFIRMED: shop("ORDERS"),
    ORDER_SHIPPED: shop("ORDERS"),
    ORDER_DELIVERED: shop("ORDERS"),
    ORDER_CANCELLED: shop("ORDERS"),
    PRODUCT_BACK_IN_STOCK: shop("ORDERS"),
    REVIEW_RESPONSE: "OTHER",
    MEDIA_APPROVED: "OTHER",
    MEDIA_REJECTED: "OTHER",
    REQUEST_NEW_MATCH: "OTHER",
    REQUEST_NEW_OFFER: "OTHER",
    REQUEST_OFFER_ACCEPTED: "OTHER",
    REQUEST_OFFER_DECLINED: "OTHER",
    REQUEST_NO_OFFERS_48H: "OTHER",
    REQUEST_APPROVED: "OTHER",
    REQUEST_REJECTED: "OTHER",
    REQUEST_EXPIRED: "OTHER",
    ROLE_CHANGE_APPROVED: "OTHER",
    ROLE_CHANGE_REJECTED: "OTHER",
    VERIFICATION_APPROVED: "OTHER",
    VERIFICATION_REJECTED: "OTHER",
    PLACE_APPROVED: "OTHER",
    PLACE_REJECTED: "OTHER",
  };
}

function relativeTime(
  date: string | Date,
  t: (key: string, values?: Record<string, number>) => string,
) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return t("justNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t("minutesAgo", { minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("hoursAgo", { hours });
  const days = Math.floor(hours / 24);
  return t("daysAgo", { days });
}

export function NotificationsClient({
  initialNotifications,
  marketplaceEnabled = false,
  socialFeedEnabled = false,
}: {
  initialNotifications: Notification[];
  marketplaceEnabled?: boolean;
  socialFeedEnabled?: boolean;
}) {
  const t = useTranslations("dashboardCore.notifications");
  const TAB_VALUES = tabValues(marketplaceEnabled, socialFeedEnabled);
  const TYPE_GROUP = typeGroup(marketplaceEnabled, socialFeedEnabled);
  const TABS: { value: FilterTab; label: string }[] = TAB_VALUES.map(
    (value) => ({ value, label: t(`tabs.${value}`) }),
  );
  const router = useRouter();
  const [tab, setTab] = useState<FilterTab>("ALL");
  const [notifications, setNotifications] =
    useState<Notification[]>(initialNotifications);
  const [isLoading, setIsLoading] = useState(false);
  // The "ALL" tab's first page was already fetched server-side (see
  // page.tsx) — skip the redundant client refetch on mount and only hit
  // the API when the tab actually changes afterward.
  const isFirstRender = useRef(true);

  const [loadFailed, setLoadFailed] = useState(false);

  const load = useCallback(async () => {
    const body = await apiGet<Notification[]>(
      `/api/notifications?${tab === "UNREAD" ? "unread=true" : ""}`,
    );
    startTransition(() => {
      if (body) setNotifications(body.data ?? []);
      setLoadFailed(body === null);
      setIsLoading(false);
    });
  }, [tab]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    startTransition(() => setIsLoading(true));
    load();
  }, [load]);

  const reload = () => {
    setIsLoading(true);
    void load();
  };

  const visible =
    tab === "ALL" || tab === "UNREAD"
      ? notifications
      : notifications.filter((n) => TYPE_GROUP[n.type] === tab);

  const onClick = async (notification: Notification) => {
    if (!notification.readAt) {
      await fetch(`/api/notifications/${notification.id}/read`, {
        method: "PATCH",
      });
    }
    router.push(notificationHref(notification));
  };

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-display-md text-text-primary">{t("title")}</h1>

      <Tabs value={tab} onValueChange={(value) => setTab(value as FilterTab)}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTab key={t.value} value={t.value}>
              {t.label}
            </TabsTab>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsPanel key={t.value} value={t.value} />
        ))}
      </Tabs>

      {isLoading ? (
        <ListSkeleton />
      ) : loadFailed ? (
        <LoadFailed onRetry={reload} />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Bell />}
          title={t("empty.title")}
          description={t("empty.body")}
        />
      ) : (
        <Card padding={false}>
          {visible.map((notification) => (
            <button
              key={notification.id}
              type="button"
              onClick={() => onClick(notification)}
              className={cn(
                "flex w-full flex-col gap-0.5 border-b border-border-subtle px-5 py-4 text-left [overflow-wrap:anywhere] last:border-b-0 hover:bg-bg-sunken",
                !notification.readAt && "bg-success-bg/40",
              )}
            >
              <span className="text-body-md font-semibold! text-text-primary">
                {notification.title}
              </span>
              <span className="text-body-sm text-text-secondary">
                {notification.message}
              </span>
              {/* "13 phút trước" is worked out from the clock: rendered on
                  the server a moment before the browser hydrates, it can
                  be a minute apart, which React reported as a hydration
                  failure and re-rendered the whole list for. */}
              <span
                className="text-body-sm text-text-tertiary"
                suppressHydrationWarning
              >
                {relativeTime(notification.createdAt, t)}
              </span>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
