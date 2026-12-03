import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasPublicPage, PUBLIC_PAGE_PROFILE_SELECT } from "@/lib/public-page";

// "Xem hồ sơ công khai" from the account menu. The session doesn't carry the
// username, so this resolves it and forwards to /profile/<username>. "me"
// can never be a username: they must be at least 3 characters long.
export default async function MyPublicProfilePage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/login?callbackUrl=/profile/me");
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: {
      username: true,
      isSuspended: true,
      deletedAt: true,
      profiles: PUBLIC_PAGE_PROFILE_SELECT,
    },
  });
  if (user && hasPublicPage(user)) {
    redirect(`/profile/${user.username}`);
  }

  // No public page to show. Forwarding anyway ended on "Không tìm thấy
  // trang", and not only for a customer: a provider or shop has none until
  // their page is published, which is everyone between signing up and being
  // verified (sweep of 03/12/2026, the camera shop account). "Trang của tôi"
  // is where they see what is still missing; a customer has no such page, so
  // their own details in settings are the nearest thing.
  const hasPageToBuild = session.user.roles.some(
    (role) => role !== "CUSTOMER" && role !== "ADMIN",
  );
  redirect(
    hasPageToBuild ? "/dashboard/my-page" : "/dashboard/settings/profile",
  );
}
