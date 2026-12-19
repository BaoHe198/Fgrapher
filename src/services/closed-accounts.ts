import { getTranslations } from "next-intl/server";

import {
  CLOSED_ACCOUNT_RETENTION_DAYS,
  closedAccountCutoff,
  closedAccountsDueWhere,
  isAnonymisedAccount,
  restoreBlockReason,
  type RestoreBlockReason,
} from "@/lib/account/closure";
import { appUrl } from "@/lib/app-url";
import {
  revalidateProfileUsername,
  revalidatePublicProfile,
} from "@/lib/cache";
import { db } from "@/lib/db";
import { bookingEmailShell, sendEmail } from "@/lib/email";
import {
  logAudit,
  processDeletion,
  requestDeletion,
} from "@/services/compliance";

/**
 * Deactivated accounts after the fact (project owner, 18/12/2026): an admin
 * can bring one back within CLOSED_ACCOUNT_RETENTION_DAYS, and after that
 * the daily retention run erases it through processDeletion().
 *
 * Closing an account only sets User.deletedAt (DELETE /api/users/me,
 * softDeleteAdminUser) after windDownAccount() has cancelled what was in
 * motion with other people. Profiles, listings and posts are not touched:
 * every public read filters on the owner's deletedAt (ACTIVE_ACCOUNT,
 * PUBLIC_USER_FILTER), so clearing it shows them again exactly as they
 * were. What windDownAccount cancelled stays cancelled — the other party
 * has been told and may have booked someone else.
 */

export class AccountRestoreError extends Error {
  constructor(public readonly reason: RestoreBlockReason | "not_found") {
    super(`Account cannot be restored: ${reason}`);
    this.name = "AccountRestoreError";
  }
}

function hasOpenDeletionRequest(userId: string) {
  return db.dataRequest
    .count({
      where: {
        userId,
        type: "DELETION",
        status: { in: ["PENDING", "PROCESSING"] },
      },
    })
    .then((count) => count > 0);
}

/** What the admin user page needs to offer, or not offer, a restore. */
export async function getAccountClosure(user: {
  id: string;
  email: string;
  deletedAt: Date | null;
}) {
  if (!user.deletedAt) return null;
  const blocked = restoreBlockReason(
    user,
    { hasOpenDeletionRequest: await hasOpenDeletionRequest(user.id) },
    new Date(),
  );
  return {
    anonymised: isAnonymisedAccount(user),
    restoreBlockedBy: blocked,
  };
}

export async function restoreClosedAccount({
  userId,
  adminId,
}: {
  userId: string;
  adminId: string;
}) {
  const now = new Date();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, username: true, deletedAt: true, name: true },
  });
  if (!user) throw new AccountRestoreError("not_found");
  const blocked = restoreBlockReason(
    user,
    { hasOpenDeletionRequest: await hasOpenDeletionRequest(userId) },
    now,
  );
  if (blocked || !user.deletedAt) {
    throw new AccountRestoreError(blocked ?? "not_closed");
  }
  const closedAt = user.deletedAt;

  // Conditional on the state just checked, so a restore can never land on
  // an account that was erased (or closed again) in the meantime.
  const restored = await db.user.updateMany({
    where: {
      id: userId,
      email: user.email,
      deletedAt: { equals: closedAt, gt: closedAccountCutoff(now) },
    },
    data: { deletedAt: null },
  });
  if (restored.count === 0) throw new AccountRestoreError("not_closed");

  await revalidatePublicProfile(userId);
  if (user.username) revalidateProfileUsername(user.username);

  await logAudit({
    actorId: adminId,
    action: "ACCOUNT_RESTORED",
    targetType: "user",
    targetId: userId,
    metadata: { closedAt: closedAt.toISOString() },
  });

  // Through the outbox like every other account email: never fails the
  // restore, retried by the email cron. Keyed on the closure it undoes, so
  // a double press sends one email, and a later closure and restore its own.
  try {
    const t = await getTranslations({
      locale: "vi",
      namespace: "libServices.email",
    });
    await sendEmail({
      to: user.email,
      subject: t("accountRestored.subject"),
      html: bookingEmailShell({
        t,
        heading: t("accountRestored.heading"),
        body: t("accountRestored.body"),
        ctaLabel: t("accountRestored.cta"),
        ctaUrl: appUrl("/login"),
      }),
      idempotencyKey: `account-restored:${userId}:${closedAt.toISOString()}`,
    });
  } catch (error) {
    console.error("[Account restore] Email to the owner failed", {
      userId,
      error,
    });
  }
}

// Each erasure runs the whole processDeletion(), which closes activity and
// writes many rows; a run keeps well inside the cron's time limit and
// leaves the rest for the next day.
const ERASURE_BATCH = 20;

/**
 * Erases every account closed more than CLOSED_ACCOUNT_RETENTION_DAYS ago,
 * through the same processDeletion() a processed deletion request takes,
 * and records it the same way: a DELETION DataRequest (the account's open
 * one if it filed one, a new one otherwise) completed by processDeletion,
 * plus an AuditLog row naming the system as the actor.
 *
 * One failure does not stop the rest. A failed account keeps its request
 * in PROCESSING and is picked up again the next day.
 */
export async function eraseExpiredClosedAccounts(now = new Date()) {
  const due = await db.user.findMany({
    where: closedAccountsDueWhere(now),
    orderBy: { deletedAt: "asc" },
    take: ERASURE_BATCH,
    select: { id: true, deletedAt: true },
  });

  let erased = 0;
  let failed = 0;
  for (const user of due) {
    try {
      // An admin may have processed this account's own deletion request
      // since the list was read; that one has already erased it.
      const stillDue = await db.user.count({
        where: { id: user.id, ...closedAccountsDueWhere(now) },
      });
      if (stillDue === 0) continue;

      const { request } = await requestDeletion(user.id);
      await db.dataRequest.update({
        where: { id: request.id },
        data: {
          status: "PROCESSING",
          note:
            request.note ??
            `Tự động ẩn danh hóa sau ${CLOSED_ACCOUNT_RETENTION_DAYS} ngày vô hiệu hóa`,
        },
      });
      await processDeletion(user.id, request.id);
      await logAudit({
        action: "ACCOUNT_AUTO_ERASED",
        targetType: "user",
        targetId: user.id,
        metadata: {
          closedAt: user.deletedAt?.toISOString(),
          retentionDays: CLOSED_ACCOUNT_RETENTION_DAYS,
          dataRequestId: request.id,
        },
      });
      erased++;
    } catch (error) {
      failed++;
      console.error("[Account erasure] Will be retried tomorrow", {
        userId: user.id,
        error,
      });
    }
  }

  return { erased, failed, batchFull: due.length === ERASURE_BATCH };
}
