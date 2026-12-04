import type { ReactNode } from "react";

import { FeatureIcon } from "@/components/icons/feature-icons";
import { NavMotionIcon } from "@/components/icons/nav-motion-icons";
import { ServiceIcon } from "@/components/icons/service-icons";
import type { NavIcon } from "@/lib/dashboard-nav";

/**
 * The drawing for each of lib/dashboard-nav.ts's items: the site's own
 * motion icons (components/icons/), the same ones the header and the
 * account menu use for the same places, so "Tin nhắn" looks the same
 * wherever it is offered. A plain module (no "use client") so server pages
 * such as "Tiện ích khác" can use the same map as the client-side menu.
 *
 * Typed by NavIcon: a menu item cannot be added without a drawing.
 */
const DRAWINGS: Record<NavIcon, (className?: string) => ReactNode> = {
  today: (c) => <FeatureIcon name="home" className={c} />,
  calendar: (c) => <FeatureIcon name="calendar" className={c} />,
  bookings: (c) => <FeatureIcon name="booking" className={c} />,
  messages: (c) => <NavMotionIcon name="messages" className={c} />,
  jobs: (c) => <FeatureIcon name="jobs" className={c} />,
  myPage: (c) => <NavMotionIcon name="account" className={c} />,
  shop: (c) => <ServiceIcon role="CAMERA_SHOP" className={c} />,
  more: (c) => <ServiceIcon role={null} className={c} />,
  settings: (c) => <FeatureIcon name="settings" className={c} />,
  admin: (c) => <FeatureIcon name="admin" className={c} />,
  requests: (c) => <FeatureIcon name="requests" className={c} />,
  newRequest: (c) => <FeatureIcon name="add" className={c} />,
  saved: (c) => <NavMotionIcon name="saved" className={c} />,
  moodboard: (c) => <FeatureIcon name="board" className={c} />,
  orders: (c) => <FeatureIcon name="orders" className={c} />,
  notifications: (c) => <FeatureIcon name="bell" className={c} />,
  places: (c) => <FeatureIcon name="place" className={c} />,
};

interface DashboardNavIconProps {
  icon: NavIcon;
  /** Size it here, and name the background it sits on (`--fg-icon-bg`). */
  className?: string;
}

export function DashboardNavIcon({ icon, className }: DashboardNavIconProps) {
  return DRAWINGS[icon](className);
}
