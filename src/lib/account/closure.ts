import type { Prisma } from "@prisma/client";

/**
 * How long a deactivated account ("Vô hiệu hóa tài khoản", or an admin's
 * "Xóa tài khoản") is kept as it was before its personal data is erased.
 * Within this window an admin can restore it; after it, the daily
 * retention cron anonymises it through processDeletion() — the same path a
 * processed deletion request takes (project owner, 18/12/2026).
 */
export const CLOSED_ACCOUNT_RETENTION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * processDeletion() swaps the address for this placeholder, which keeps the
 * unique constraint satisfied and is the one durable mark that an account
 * has been anonymised: the User row itself stays, with deletedAt set, exactly
 * like a deactivated one. `.invalid` can never receive mail, so no real
 * account can carry it.
 */
const ANONYMISED_EMAIL_DOMAIN = "@fgrapher.invalid";

export function anonymisedEmailFor(userId: string) {
  return `deleted-${userId}${ANONYMISED_EMAIL_DOMAIN}`;
}

interface ClosableAccount {
  id: string;
  email: string;
  deletedAt: Date | null;
}

export function isAnonymisedAccount(user: Pick<ClosableAccount, "email">) {
  return user.email.endsWith(ANONYMISED_EMAIL_DOMAIN);
}

/** When a closed account's personal data is erased. */
export function closedAccountErasureDate(deletedAt: Date) {
  return new Date(deletedAt.getTime() + CLOSED_ACCOUNT_RETENTION_DAYS * DAY_MS);
}

/** Accounts closed before this moment are due for erasure. */
export function closedAccountCutoff(now: Date) {
  return new Date(now.getTime() - CLOSED_ACCOUNT_RETENTION_DAYS * DAY_MS);
}

export type AccountClosureState = "active" | "closed" | "anonymised";

export function accountClosureState(
  user: Pick<ClosableAccount, "email" | "deletedAt">,
): AccountClosureState {
  if (!user.deletedAt) return "active";
  return isAnonymisedAccount(user) ? "anonymised" : "closed";
}

export type RestoreBlockReason =
  "not_closed" | "anonymised" | "window_passed" | "deletion_requested";

/**
 * Why an account cannot be restored, or null when it can. Restorable means:
 * closed, not anonymised yet, closed less than the retention window ago,
 * and with no open deletion request — someone who asked to be erased is not
 * brought back by an admin's button; that request is rejected first, at
 * /admin/data-requests.
 *
 * The window is strict, and the erasure selection below uses the same
 * cutoff, so the two never overlap: once an account is due for erasure it
 * can no longer be restored, even if the daily run has not reached it yet.
 */
export function restoreBlockReason(
  user: Pick<ClosableAccount, "email" | "deletedAt">,
  { hasOpenDeletionRequest }: { hasOpenDeletionRequest: boolean },
  now: Date,
): RestoreBlockReason | null {
  const state = accountClosureState(user);
  if (state === "active") return "not_closed";
  if (state === "anonymised") return "anonymised";
  if (user.deletedAt! <= closedAccountCutoff(now)) return "window_passed";
  if (hasOpenDeletionRequest) return "deletion_requested";
  return null;
}

/** Whether the daily retention run should anonymise this account now. */
export function isDueForAutoErasure(
  user: Pick<ClosableAccount, "email" | "deletedAt">,
  now: Date,
) {
  return (
    accountClosureState(user) === "closed" &&
    user.deletedAt! <= closedAccountCutoff(now)
  );
}

/** isDueForAutoErasure() as a query. */
export function closedAccountsDueWhere(now: Date): Prisma.UserWhereInput {
  return {
    deletedAt: { lte: closedAccountCutoff(now) },
    NOT: { email: { endsWith: ANONYMISED_EMAIL_DOMAIN } },
  };
}

/** Closed and not anonymised: the accounts an admin may still look at. */
export const CLOSED_NOT_ANONYMISED_WHERE: Prisma.UserWhereInput = {
  deletedAt: { not: null },
  NOT: { email: { endsWith: ANONYMISED_EMAIL_DOMAIN } },
};
