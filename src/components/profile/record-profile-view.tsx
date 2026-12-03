"use client";

import { useEffect } from "react";

import { recordRecentlyViewed } from "@/lib/recently-viewed";

/**
 * Notes, in this browser only, that this profile was opened, for the "Đã
 * xem gần đây" row (lib/recently-viewed.ts). Nothing is sent anywhere. The
 * page leaves it out on the owner's own profile.
 */
export function RecordProfileView({ username }: { username: string }) {
  useEffect(() => {
    recordRecentlyViewed(username);
  }, [username]);
  return null;
}
