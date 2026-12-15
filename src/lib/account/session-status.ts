import { cache } from "react";

import { db } from "@/lib/db";

// Share the live account lookup within a Server Component render.
export const loadAccountStatus = cache(async function loadAccountStatus(
  userId: string,
) {
  return db.user.findUnique({
    where: { id: userId },
    // dateOfBirth is here for (dashboard)/layout.tsx's "finish your profile"
    // redirect, so that layout shares this lookup instead of running its own.
    select: {
      isSuspended: true,
      deletedAt: true,
      dateOfBirth: true,
      sessionVersion: true,
    },
  });
});
