import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import { isUniqueViolation } from "@/lib/db-lock";
import { resolvePartyName } from "@/lib/party-name";
import { PUBLIC_PAGE_PROFILES } from "@/lib/public-page";
import { vietnamDateKey } from "@/lib/vietnam/date";
import { notify } from "@/services/notification";

/**
 * One notification per follower, per person followed, per Vietnam day.
 * Unfollowing and following again the same day is not news twice; the
 * deterministic id makes the second notify() an upsert that changes nothing
 * (the same mechanism the cron reminders use).
 */
export function newFollowerNotificationId(
  followerId: string,
  followingId: string,
  now = new Date(),
) {
  return `new-follower:${followerId}:${followingId}:${vietnamDateKey(now)}`;
}

/**
 * Follows `followingId`. Returns whether a new follow was created; pressing
 * Follow on someone already followed is not an error and sends nothing.
 */
export async function followUser(followerId: string, followingId: string) {
  try {
    await db.follow.create({ data: { followerId, followingId } });
  } catch (error: unknown) {
    // Already following, or two presses at once and the other insert won.
    // Either way the row is there, which is all this call promises, and
    // the one that created it has already sent the notification.
    if (isUniqueViolation(error)) return { created: false };
    throw error;
  }

  const follower = await db.user.findUnique({
    where: { id: followerId },
    select: {
      name: true,
      firstName: true,
      username: true,
      // Named as their public page and the chat name them.
      profiles: {
        where: PUBLIC_PAGE_PROFILES,
        select: { displayName: true },
        orderBy: { role: "asc" },
        take: 1,
      },
    },
  });
  const nt = await getTranslations("libServices.notifications");
  // In-app only (no email payload); notify() applies the recipient's
  // "Người theo dõi mới" toggle and the social feature flag.
  await notify({
    notificationId: newFollowerNotificationId(followerId, followingId),
    userId: followingId,
    type: "NEW_FOLLOWER",
    title: nt("follow.new.title"),
    message: nt("follow.new.message", {
      name: follower
        ? resolvePartyName(follower, nt("follow.someone"))
        : nt("follow.someone"),
    }),
    data: { followerId },
  });

  return { created: true };
}
